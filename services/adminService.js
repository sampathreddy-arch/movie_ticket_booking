const User = require('../models/User');
const Show = require('../models/Show');
const Booking = require('../models/Booking');

/**
 * Aggregation helpers for the administrator dashboard and reports.
 */
async function getDashboardStats() {
  const now = new Date();

  const [
    totalUsers,
    totalAdmins,
    totalShows,
    upcomingShowDocs,
    activeBookingDocs,
    valueAgg,
    cancelledGroups,
    recentBookings,
    recentUsers,
    recentShows
  ] = await Promise.all([
    User.countDocuments({ role: 'user' }),
    User.countDocuments({ role: 'admin' }),
    Show.countDocuments(),
    Show.find({ status: 'scheduled', showTime: { $gt: now } })
      .select('_id totalSeats showTime movieName')
      .lean(),
    Booking.find({ bookingStatus: 'active' }).select('bookingId showId seatNumber ticketPrice').lean(),
    Booking.aggregate([
      { $match: { bookingStatus: 'active' } },
      { $group: { _id: null, total: { $sum: '$ticketPrice' } } }
    ]),
    Booking.distinct('bookingId', { bookingStatus: 'cancelled' }),
    Booking.find({ bookingStatus: 'active' })
      .sort({ createdAt: -1 })
      .limit(25)
      .populate('showId', 'movieName')
      .lean(),
    User.find({}).sort({ createdAt: -1 }).limit(5).select('name role createdAt').lean(),
    Show.find({}).sort({ createdAt: -1 }).limit(5).select('movieName theatreName showTime createdAt').lean()
  ]);

  const activeGroups = new Set(activeBookingDocs.map((booking) => booking.bookingId));
  const bookedByShow = new Map();
  for (const booking of activeBookingDocs) {
    const key = String(booking.showId);
    bookedByShow.set(key, (bookedByShow.get(key) || 0) + 1);
  }

  const totalAvailableSeats = upcomingShowDocs.reduce((sum, show) => {
    const booked = bookedByShow.get(String(show._id)) || 0;
    return sum + Math.max(show.totalSeats - booked, 0);
  }, 0);

  const activity = [
    ...recentBookings.map((booking) => ({
      type: 'booking',
      title: 'Seats booked',
      description: `${booking.seatNumber} for ${booking.showId?.movieName || 'a show'}`,
      meta: booking.bookingId,
      time: booking.createdAt
    })),
    ...recentUsers.map((user) => ({
      type: 'user',
      title: user.role === 'admin' ? 'Administrator account' : 'New user registered',
      description: user.name,
      time: user.createdAt
    })),
    ...recentShows.map((show) => ({
      type: 'show',
      title: 'Show scheduled',
      description: `${show.movieName} · ${show.theatreName}`,
      time: show.createdAt
    }))
  ]
    .sort((a, b) => new Date(b.time) - new Date(a.time))
    .slice(0, 12);

  return {
    totalUsers,
    totalAdmins,
    totalShows,
    upcomingShows: upcomingShowDocs.length,
    totalBookings: activeGroups.size,
    cancelledBookings: cancelledGroups.length,
    totalBookingValue: valueAgg[0]?.total || 0,
    totalAvailableSeats,
    activeSeatReservations: activeBookingDocs.length,
    upcomingShowSeatCapacity: upcomingShowDocs.reduce((sum, show) => sum + show.totalSeats, 0),
    recentActivity: activity
  };
}

async function getReports() {
  const now = new Date();
  const from = new Date(now.getTime() - 29 * 24 * 60 * 60 * 1000);
  from.setHours(0, 0, 0, 0);

  const [revenueByDay, topMovies, newUsersByDay, activeGroups, cancelledGroups, upcomingShows] =
    await Promise.all([
      Booking.aggregate([
        { $match: { bookingStatus: 'active', bookingDate: { $gte: from } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$bookingDate' } },
            revenue: { $sum: '$ticketPrice' },
            seats: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Booking.aggregate([
        { $match: { bookingStatus: 'active' } },
        {
          $lookup: {
            from: 'shows',
            localField: 'showId',
            foreignField: '_id',
            as: 'show'
          }
        },
        { $unwind: '$show' },
        {
          $group: {
            _id: '$show.movieName',
            seats: { $sum: 1 },
            revenue: { $sum: '$ticketPrice' }
          }
        },
        { $sort: { revenue: -1 } },
        { $limit: 8 }
      ]),
      User.aggregate([
        { $match: { role: 'user', createdAt: { $gte: from } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            users: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } }
      ]),
      Booking.distinct('bookingId', { bookingStatus: 'active' }),
      Booking.distinct('bookingId', { bookingStatus: 'cancelled' }),
      Show.find({ status: 'scheduled', showTime: { $gt: now } })
        .select('_id movieName theatreName showTime totalSeats ticketPrice')
        .sort({ showTime: 1 })
        .limit(25)
        .lean()
    ]);

  const bookedByShow = await Booking.aggregate([
    {
      $match: {
        bookingStatus: 'active',
        showId: { $in: upcomingShows.map((show) => show._id) }
      }
    },
    { $group: { _id: '$showId', booked: { $sum: 1 } } }
  ]);
  const bookedMap = new Map(bookedByShow.map((item) => [String(item._id), item.booked]));

  const occupancy = upcomingShows.slice(0, 10).map((show) => {
    const booked = bookedMap.get(String(show._id)) || 0;
    return {
      showId: show._id,
      movieName: show.movieName,
      theatreName: show.theatreName,
      showTime: show.showTime,
      totalSeats: show.totalSeats,
      bookedSeats: booked,
      occupancyPercent: show.totalSeats ? Math.round((booked / show.totalSeats) * 100) : 0
    };
  });

  return {
    summary: {
      activeBookings: activeGroups.length,
      cancelledBookings: cancelledGroups.length
    },
    revenueByDay,
    topMovies,
    newUsersByDay,
    occupancy
  };
}

module.exports = { getDashboardStats, getReports };
