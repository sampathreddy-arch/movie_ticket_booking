const Booking = require('../models/Booking');
const Show = require('../models/Show');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { groupBookings, showSummary } = require('../utils/bookings');
const { getBookingDeadline } = require('../utils/seats');
const {
  createBooking: createBookingService,
  getBookingGroup,
  cancelBookingGroup
} = require('../services/bookingService');

/**
 * Mokshith (252U1R7074) - Checkpoint 5
 * Bookings are seat-level reservation documents grouped by bookingId.
 */
const createBooking = asyncHandler(async (req, res) => {
  const result = await createBookingService({
    userId: req.user._id,
    showId: req.body.showId,
    seatNumbers: req.body.seatNumbers
  });

  res.status(201).json({
    success: true,
    message: 'Booking confirmed. Your seats are reserved.',
    booking: result
  });
});

function decorateGroup(group, show) {
  return {
    ...group,
    show: showSummary(show),
    bookingDeadline: show ? getBookingDeadline(show.showTime) : null,
    canCancel:
      Boolean(show) &&
      group.bookingStatus === 'active' &&
      new Date(show.showTime).getTime() > Date.now()
  };
}

const getMyBookings = asyncHandler(async (req, res) => {
  const status = req.query.status || 'all';
  const query = { userId: req.user._id };
  if (status === 'active' || status === 'cancelled') query.bookingStatus = status;

  const bookings = await Booking.find(query).sort({ createdAt: -1 }).lean();
  const groups = groupBookings(bookings);
  const showIds = [...new Set(groups.map((group) => String(group.showId)))];
  const shows = await Show.find({ _id: { $in: showIds } }).lean();
  const showMap = new Map(shows.map((show) => [String(show._id), show]));

  const data = groups
    .map((group) => decorateGroup(group, showMap.get(String(group.showId))))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const activeCount = data.filter((booking) => booking.bookingStatus === 'active').length;
  const totalSpent = data
    .filter((booking) => booking.bookingStatus === 'active')
    .reduce((sum, booking) => sum + booking.totalAmount, 0);

  res.status(200).json({
    success: true,
    data,
    summary: { totalBookings: data.length, activeBookings: activeCount, totalSpent }
  });
});

const getBooking = asyncHandler(async (req, res) => {
  const booking = await getBookingGroup({ bookingId: req.params.id, user: req.user });
  res.status(200).json({ success: true, booking });
});

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await cancelBookingGroup({ bookingId: req.params.id, user: req.user });
  res.status(200).json({
    success: true,
    message: 'Booking cancelled. Reserved seats have been released.',
    booking
  });
});

function escapeRegex(value = '') {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Administrator booking list: grouped at ticket level, searchable across
 * booking ID, customer and movie. Powers the admin booking management page.
 */
const getAdminBookings = asyncHandler(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const status = req.query.status || 'all';
  const search = String(req.query.search || '').trim();

  const match = {};
  if (status === 'active' || status === 'cancelled') match.bookingStatus = status;
  if (req.query.showId) match.showId = req.query.showId;

  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'users',
        localField: 'userId',
        foreignField: '_id',
        as: 'userDoc',
        pipeline: [{ $project: { name: 1, email: 1, phone: 1, role: 1, createdAt: 1 } }]
      }
    },
    {
      $lookup: {
        from: 'shows',
        localField: 'showId',
        foreignField: '_id',
        as: 'showDoc',
        pipeline: [
          {
            $project: {
              movieName: 1,
              posterUrl: 1,
              theatreName: 1,
              screenNumber: 1,
              showTime: 1,
              ticketPrice: 1,
              status: 1,
              totalSeats: 1
            }
          }
        ]
      }
    },
    {
      $addFields: {
        user: { $arrayElemAt: ['$userDoc', 0] },
        show: { $arrayElemAt: ['$showDoc', 0] }
      }
    }
  ];

  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    pipeline.push({
      $match: {
        $or: [
          { bookingId: regex },
          { 'user.name': regex },
          { 'user.email': regex },
          { 'show.movieName': regex },
          { 'show.theatreName': regex }
        ]
      }
    });
  }

  pipeline.push(
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: '$bookingId',
        bookingId: { $first: '$bookingId' },
        userId: { $first: '$userId' },
        user: { $first: '$user' },
        showId: { $first: '$showId' },
        show: { $first: '$show' },
        seats: { $push: '$seatNumber' },
        ticketPrice: { $first: '$ticketPrice' },
        totalAmount: { $sum: '$ticketPrice' },
        bookingStatus: { $first: '$bookingStatus' },
        bookingDate: { $first: '$bookingDate' },
        cancelledAt: { $max: '$cancelledAt' },
        createdAt: { $first: '$createdAt' },
        updatedAt: { $max: '$updatedAt' }
      }
    },
    { $sort: { createdAt: -1 } },
    {
      $facet: {
        data: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        meta: [{ $count: 'total' }]
      }
    }
  );

  const [result] = await Booking.aggregate(pipeline);
  const total = result.meta[0]?.total || 0;
  const data = result.data.map((group) => ({
    ...group,
    seats: group.seats.sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    ),
    bookingDeadline: group.show ? getBookingDeadline(group.show.showTime) : null,
    canCancel:
      Boolean(group.show) &&
      group.bookingStatus === 'active' &&
      new Date(group.show.showTime).getTime() > Date.now()
  }));

  res.status(200).json({
    success: true,
    data,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 }
  });
});

module.exports = { createBooking, getMyBookings, getBooking, cancelBooking, getAdminBookings };
