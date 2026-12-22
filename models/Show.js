const mongoose = require('mongoose');
const {
  calculateTotalSeats,
  normalizeSeatList,
  isValidSeatLabel,
  getBookingDeadline,
  isBookingOpen
} = require('../utils/seats');

/**
 * Mokshith (252U1R7074) - Checkpoint 5
 * Shows collection. Admins manage show scheduling, pricing, theatre, screen and
 * the seat layout. totalSeats is derived from the layout so it cannot drift.
 */
const showSchema = new mongoose.Schema(
  {
    movieName: {
      type: String,
      required: [true, 'Movie name is required'],
      trim: true,
      maxlength: [150, 'Movie name is too long']
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [3000, 'Description is too long']
    },
    posterUrl: {
      type: String,
      trim: true,
      default: ''
    },
    genre: {
      type: String,
      required: [true, 'Genre is required'],
      trim: true,
      maxlength: [80, 'Genre is too long']
    },
    language: {
      type: String,
      required: [true, 'Language is required'],
      trim: true,
      maxlength: [50, 'Language is too long']
    },
    duration: {
      type: Number,
      required: [true, 'Duration is required'],
      min: [1, 'Duration must be positive'],
      max: [600, 'Duration cannot exceed 600 minutes']
    },
    theatreName: {
      type: String,
      required: [true, 'Theatre name is required'],
      trim: true,
      maxlength: [120, 'Theatre name is too long']
    },
    screenNumber: {
      type: String,
      required: [true, 'Screen number is required'],
      trim: true,
      maxlength: [20, 'Screen number is too long']
    },
    showTime: {
      type: Date,
      required: [true, 'Show time is required'],
      index: true
    },
    ticketPrice: {
      type: Number,
      required: [true, 'Ticket price is required'],
      min: [1, 'Ticket price must be positive'],
      max: [100000, 'Ticket price is too high']
    },
    totalSeats: {
      type: Number,
      min: 0
    },
    seatLayout: {
      rows: {
        type: Number,
        required: true,
        min: [1, 'At least one row is required'],
        max: [26, 'Maximum 26 rows are supported']
      },
      seatsPerRow: {
        type: Number,
        required: true,
        min: [1, 'At least one seat per row is required'],
        max: [30, 'Maximum 30 seats per row are supported']
      },
      aisleAfter: {
        type: Number,
        default: 0,
        min: 0,
        max: 30
      },
      unavailableSeats: {
        type: [String],
        default: []
      }
    },
    status: {
      type: String,
      enum: ['scheduled', 'cancelled', 'completed'],
      default: 'scheduled',
      index: true
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    // Used only by the sample-data script so re-seeding is predictable.
    isDemo: {
      type: Boolean,
      default: false,
      select: false
    }
  },
  {
    optimisticConcurrency: true, timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

showSchema.virtual('bookingDeadline').get(function bookingDeadline() {
  return getBookingDeadline(this.showTime);
});

showSchema.virtual('isBookingOpen').get(function showIsBookingOpen() {
  return isBookingOpen(this);
});

// Mongoose 9 no longer passes a callback to document middleware, so these
// hooks complete by returning (or throwing) instead of calling next().
showSchema.pre('validate', function normalizeLayout() {
  if (this.seatLayout) {
    this.seatLayout.unavailableSeats = normalizeSeatList(this.seatLayout.unavailableSeats);
    this.totalSeats = calculateTotalSeats(this.seatLayout);
  }
});

showSchema.pre('validate', function validateUnavailableSeats() {
  if (!this.seatLayout) return;
  const invalid = (this.seatLayout.unavailableSeats || []).filter(
    (seat) => !isValidSeatLabel(seat, this.seatLayout)
  );
  if (invalid.length) {
    throw new Error(`Invalid unavailable seat label(s): ${invalid.join(', ')}`);
  }
});

showSchema.index({ showTime: 1, status: 1 });
// `language` stores the movie language (English, Telugu, Hindi ...), NOT a
// MongoDB text-search language. Without language_override, MongoDB would read
// that field as a language name and reject documents such as Telugu with
// "language override unsupported". Point the override at an unused field.
showSchema.index(
  { movieName: 'text', theatreName: 'text', genre: 'text', language: 'text' },
  { language_override: 'textSearchLanguage' }
);

module.exports = mongoose.model('Show', showSchema);
