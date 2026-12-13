import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false means queries leave this out unless asked with .select('+passwordHash')
    passwordHash: { type: String, required: true, select: false },
    // Public status page URL: /status/<statusSlug>
    statusSlug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      match: /^[a-z0-9-]{3,50}$/,
    },
  },
  {
    timestamps: true,
    toJSON: {
      // Shape every user sent to the client: `id` instead of `_id`, never the hash.
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      },
    },
  },
);

export const User = mongoose.model('User', userSchema);
