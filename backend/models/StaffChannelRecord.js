const mongoose = require('mongoose');

const staffChannelRecordSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    type: { type: String, enum: ['social_media', 'whatsapp'], required: true },
    platform: {
      type: String,
      enum: ['instagram', 'facebook', 'youtube', 'whatsapp', 'pinterest', 'other'],
      default: 'other',
    },
    name: { type: String, required: true, trim: true },
    label: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
    storeName: { type: String, lowercase: true, default: 'plantsingarden', index: true },
  },
  {
    timestamps: true,
    collection: 'staff_channels',
  }
);

staffChannelRecordSchema.methods.toClientJSON = function () {
  return {
    id: this.id,
    type: this.type,
    platform: this.platform,
    name: this.name,
    label: this.label,
    active: this.active,
  };
};

module.exports = mongoose.model('StaffChannelRecord', staffChannelRecordSchema);
