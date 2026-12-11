const mongoose = require('mongoose');

/**
 * Varun Kumar (252U1R7094) - Data Rule (Checkpoint 6)
 * Each document is ONE active seat reservation. A shared bookingId groups the
 * seats purchased together. The partial unique index is the final database-level
 * guard against two users reserving the same seat for the same show.
 *
 * Cancelled bookings are retained for history but excluded from the index, so
 * they automatically release their seats.
 */
const bookingSchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      required: true,
      index: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    showId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Show',
      required: true,
      index: true
    },
    seatNumber: {
      type: String,
      required: true,
      uppercase: true,
      trim: true
    },
    ticketPrice: {
      type: Number,
      required: true,
      min: [1, 'Ticket price must be positive']
    },
    bookingStatus: {
      type: String,
      enum: ['active', 'cancelled'],
      default: 'active',
      index: true
    },
    bookingDate: {
      type: Date,
      default: Date.now
    },
    cancelledAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

bookingSchema.index(
  { showId: 1, seatNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { bookingStatus: 'active' },
    name: 'uniq_active_show_seat'
  }
);
bookingSchema.index({ bookingId: 1, bookingStatus: 1 });
bookingSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
