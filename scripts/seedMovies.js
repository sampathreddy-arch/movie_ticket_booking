require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Show = require('../models/Show');
const Booking = require('../models/Booking');

/**
 * Sample catalogue with future showtimes generated at runtime. Re-running this
 * script replaces only previous demo shows (isDemo=true) when they have no
 * active bookings. Real/admin-created data is untouched.
 */
const MOVIES = [
  {
    movieName: 'The Last Horizon',
    description:
      'A deep-space navigator wakes from cryosleep to find her crew gone and a signal calling from beyond the edge of the known universe.',
    posterUrl: '/images/posters/last-horizon.jpg',
    genre: 'Sci-Fi / Adventure',
    language: 'English',
    duration: 128,
    theatreName: 'PVR ICON · Forum Mall',
    screenNumber: 'Screen 1',
    ticketPrice: 380,
    layout: { rows: 8, seatsPerRow: 12, aisleAfter: 6, unavailableSeats: ['H11', 'H12'] }
  },
  {
    movieName: 'Monsoon Letters',
    description:
      'Two strangers exchange handwritten letters through a railway lost-and-found and discover a connection that spans cities, seasons and secrets.',
    posterUrl: '/images/posters/monsoon-letters.jpg',
    genre: 'Romance / Drama',
    language: 'Telugu',
    duration: 116,
    theatreName: 'AMB Cinemas · Gachibowli',
    screenNumber: 'Screen 3',
    ticketPrice: 290,
    layout: { rows: 7, seatsPerRow: 12, aisleAfter: 6, unavailableSeats: ['A1', 'G12'] }
  },
  {
    movieName: 'Midnight Protocol',
    description:
      'A disgraced cyber analyst has one night to stop a blackout that will paralyse a city, while every agency in the country hunts her.',
    posterUrl: '/images/posters/midnight-protocol.jpg',
    genre: 'Thriller / Action',
    language: 'English',
    duration: 124,
    theatreName: 'INOX · GVK One',
    screenNumber: 'Screen 2',
    ticketPrice: 340,
    layout: { rows: 8, seatsPerRow: 14, aisleAfter: 7, unavailableSeats: ['B5', 'B6'] }
  },
  {
    movieName: 'Neon City',
    description:
      'In a rain-soaked megacity, a delivery rider and an underground DJ stumble onto a corporate conspiracy hidden inside a pop song.',
    posterUrl: '/images/posters/neon-city.jpg',
    genre: 'Cyberpunk / Thriller',
    language: 'Hindi',
    duration: 132,
    theatreName: 'PVR ICON · Forum Mall',
    screenNumber: 'Screen 4',
    ticketPrice: 420,
    layout: { rows: 8, seatsPerRow: 12, aisleAfter: 6, unavailableSeats: ['F1', 'F2', 'F3'] }
  },
  {
    movieName: 'The Silent Orbit',
    description:
      'A lone maintenance engineer on a forgotten space station begins receiving messages from a version of herself who has not been born yet.',
    posterUrl: '/images/posters/silent-orbit.jpg',
    genre: 'Sci-Fi / Mystery',
    language: 'English',
    duration: 109,
    theatreName: 'AMB Cinemas · Gachibowli',
    screenNumber: 'Screen 1',
    ticketPrice: 310,
    layout: { rows: 7, seatsPerRow: 10, aisleAfter: 5, unavailableSeats: ['G10'] }
  },
  {
    movieName: 'Crimson Route',
    description:
      'A former getaway driver is pulled back for one final run across three states, with a detective and a rival crew closing in.',
    posterUrl: '/images/posters/crimson-route.jpg',
    genre: 'Action / Crime',
    language: 'Tamil',
    duration: 121,
    theatreName: 'INOX · GVK One',
    screenNumber: 'Screen 5',
    ticketPrice: 300,
    layout: { rows: 8, seatsPerRow: 14, aisleAfter: 7, unavailableSeats: ['C8', 'C9'] }
  },
  {
    movieName: 'Echoes of Tomorrow',
    description:
      'A small-town archivist finds recordings of future conversations and must decide whether to change what she hears.',
    posterUrl: '/images/posters/echoes-tomorrow.jpg',
    genre: 'Drama / Mystery',
    language: 'Telugu',
    duration: 118,
    theatreName: 'Asian Cinemas · Kukatpally',
    screenNumber: 'Screen 2',
    ticketPrice: 240,
    layout: { rows: 7, seatsPerRow: 12, aisleAfter: 6, unavailableSeats: ['A12'] }
  },
  {
    movieName: 'Wildfire Season',
    description:
      'A volunteer firefighting crew and a wildlife photographer fight to save a mountain town during the worst fire season on record.',
    posterUrl: '/images/posters/wildfire-season.jpg',
    genre: 'Adventure / Drama',
    language: 'Hindi',
    duration: 126,
    theatreName: 'Asian Cinemas · Kukatpally',
    screenNumber: 'Screen 4',
    ticketPrice: 270,
    layout: { rows: 8, seatsPerRow: 12, aisleAfter: 6, unavailableSeats: ['H1', 'H2'] }
  }
];

function futureDate(dayOffset, hour, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hour, minute, 0, 0);
  return date;
}

async function seedMovies() {
  await connectDB();

  const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  let admin = adminEmail ? await User.findOne({ email: adminEmail, role: 'admin' }) : null;
  if (!admin) admin = await User.findOne({ role: 'admin' });
  if (!admin) {
    throw new Error('No administrator found. Run "npm run seed:admin" first.');
  }

  const oldDemoShows = await Show.find({ isDemo: true }).select('_id');
  if (oldDemoShows.length) {
    const activeBookings = await Booking.countDocuments({
      showId: { $in: oldDemoShows.map((show) => show._id) },
      bookingStatus: 'active'
    });
    if (activeBookings > 0) {
      console.log('Demo shows already have active bookings, so the sample catalogue was left unchanged.');
      console.log(`Administrator: ${admin.email}`);
      return;
    }
    await Show.deleteMany({ isDemo: true });
    console.log(`Removed ${oldDemoShows.length} previous demo show(s).`);
  }

  const showPlans = [
    { day: 1, hour: 18, minute: 30 },
    { day: 2, hour: 14, minute: 0 },
    { day: 3, hour: 21, minute: 0 }
  ];

  const documents = [];
  for (const movie of MOVIES) {
    for (const plan of showPlans) {
      documents.push({
        movieName: movie.movieName,
        description: movie.description,
        posterUrl: movie.posterUrl,
        genre: movie.genre,
        language: movie.language,
        duration: movie.duration,
        theatreName: movie.theatreName,
        screenNumber: movie.screenNumber,
        showTime: futureDate(plan.day, plan.hour, plan.minute),
        ticketPrice: movie.ticketPrice,
        seatLayout: movie.layout,
        status: 'scheduled',
        createdBy: admin._id,
        isDemo: true
      });
    }
  }

  const inserted = await Show.insertMany(documents);
  console.log(`Seeded ${inserted.length} future shows for ${MOVIES.length} movies.`);
  console.log(`Administrator: ${admin.email}`);
  console.log('Showtimes are dynamically generated for tomorrow and the next two days.');
}

seedMovies()
  .then(async () => {
    await disconnectDB();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('Movie seed failed:', error.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });

