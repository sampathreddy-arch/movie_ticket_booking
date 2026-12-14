const Show = require('../models/Show');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { isValidSeatLabel, normalizeSeatList } = require('../utils/seats');
const { getSeatAvailability, assertLayoutPreservesActiveBookings } = require('../services/bookingService');

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function validateSeatLayout(layout) {
  if (!layout || !Number.isInteger(Number(layout.rows)) || !Number.isInteger(Number(layout.seatsPerRow))) {
    throw new ApiError(400, 'A valid seat layout with rows and seats per row is required.');
  }
  const unavailable = normalizeSeatList(layout.unavailableSeats || []);
  const invalid = unavailable.filter((seat) => !isValidSeatLabel(seat, layout));
  if (invalid.length) {
    throw new ApiError(400, `Invalid unavailable seat label(s): ${invalid.join(', ')}.`);
  }
  return { ...layout, unavailableSeats: unavailable };
}

/** Public browse/search/filter endpoint used by the movie and show pages. */
const getShows = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 100, 100);
  const { search, genre, language, status, includePast } = req.query;
  const query = {};

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    query.$or = [
      { movieName: regex },
      { theatreName: regex },
      { genre: regex },
      { language: regex }
    ];
  }
  // Genres can be combined ("Sci-Fi / Adventure"), so filtering is partial and
  // case-insensitive. Language filtering is exact.
  if (genre) query.genre = new RegExp(escapeRegex(genre), 'i');
  if (language) query.language = new RegExp(`^${escapeRegex(language)}$`, 'i');

  if (status && ['scheduled', 'cancelled', 'completed'].includes(status)) {
    query.status = status;
  } else if (includePast !== 'true') {
    query.status = 'scheduled';
    query.showTime = { $gt: new Date() };
  }

  const [shows, total] = await Promise.all([
    Show.find(query)
      
      .sort({ showTime: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean({ virtuals: true }),
    Show.countDocuments(query)
  ]);

  res.status(200).json({
    success: true,
    data: shows,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  });
});

const getShow = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.id)
    
    .lean({ virtuals: true });
  if (!show) throw new ApiError(404, 'Show not found.');

  const bookedCount = await Booking.countDocuments({ showId: show._id, bookingStatus: 'active' });
  res.status(200).json({
    success: true,
    show: { ...show, bookedSeats: bookedCount, availableSeats: show.totalSeats - bookedCount }
  });
});

const getShowSeats = asyncHandler(async (req, res) => {
  const data = await getSeatAvailability(req.params.id);
  res.status(200).json({ success: true, ...data });
});

/** Administrators only (enforced in showRoutes). */
const createShow = asyncHandler(async (req, res) => {
  const layout = validateSeatLayout(req.body.seatLayout);
  const show = await Show.create({
    movieName: req.body.movieName,
    description: String(req.body.description).replace(/<[^>]*>/g, '').trim(),
    posterUrl: req.body.posterUrl || '',
    genre: req.body.genre,
    language: req.body.language,
    duration: req.body.duration,
    theatreName: req.body.theatreName,
    screenNumber: req.body.screenNumber,
    showTime: req.body.showTime,
    ticketPrice: req.body.ticketPrice,
    seatLayout: layout,
    status: 'scheduled',
    createdBy: req.user._id
  });

  res.status(201).json({
    success: true,
    message: 'Show created successfully.',
    show
  });
});

const updateShow = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.id);
  if (!show) throw new ApiError(404, 'Show not found.');

  const activeBookings = await Booking.countDocuments({ showId: show._id, bookingStatus: 'active' });

  if (req.body.status && req.body.status !== 'scheduled' && activeBookings > 0) {
    throw new ApiError(409, 'Cancel or move active bookings before changing this show status.');
  }

  if (req.body.showTime && new Date(req.body.showTime).getTime() !== show.showTime.getTime() && activeBookings > 0) {
    throw new ApiError(409, 'The show time cannot be changed while active bookings exist.');
  }

  if (req.body.seatLayout) {
    const currentLayout = typeof show.seatLayout?.toObject === 'function'
      ? show.seatLayout.toObject()
      : show.seatLayout || {};
    const mergedLayout = validateSeatLayout({
      ...currentLayout,
      ...req.body.seatLayout
    });
    await assertLayoutPreservesActiveBookings(show._id, mergedLayout);

    const activeSeats = await Booking.find({ showId: show._id, bookingStatus: 'active' })
      .select('seatNumber')
      .lean();
    const newUnavailable = new Set(mergedLayout.unavailableSeats);
    const conflict = activeSeats.find((booking) => newUnavailable.has(booking.seatNumber));
    if (conflict) {
      throw new ApiError(409, `Seat ${conflict.seatNumber} is actively booked and cannot be marked unavailable.`);
    }
    show.seatLayout = mergedLayout;
  }

  const editable = [
    'movieName',
    'genre',
    'language',
    'duration',
    'theatreName',
    'screenNumber',
    'showTime',
    'ticketPrice',
    'status',
    'posterUrl'
  ];
  for (const field of editable) {
    if (req.body[field] !== undefined) show[field] = req.body[field];
  }
  if (req.body.description !== undefined) {
    show.description = String(req.body.description).replace(/<[^>]*>/g, '').trim();
  }

  await show.save();
  res.status(200).json({
    success: true,
    message: 'Show updated successfully.',
    show
  });
});

const deleteShow = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.id);
  if (!show) throw new ApiError(404, 'Show not found.');

  const activeBookings = await Booking.countDocuments({ showId: show._id, bookingStatus: 'active' });
  if (activeBookings > 0) {
    throw new ApiError(
      409,
      'This show has active bookings and is not eligible for deletion. Cancel those bookings first.'
    );
  }

  const result = await Show.deleteOne({ _id: show._id, __v: show.__v });
  if (!result.deletedCount) throw new ApiError(409, 'Show changed during deletion. Refresh and retry.');
  res.status(200).json({
    success: true,
    message: 'Show deleted successfully.'
  });
});

module.exports = { getShows, getShow, getShowSeats, createShow, updateShow, deleteShow };
