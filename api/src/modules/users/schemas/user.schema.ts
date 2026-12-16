import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

export const USER_ROLES = ['USER', 'ADMIN', 'SELLER'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const AVATAR_PRESETS = [
  'farmer',
  'waving',
  'smiling',
  'thumbs-up',
  'pointing',
  'celebrating',
  'thinking',
  'winking',
  'sunglasses',
  'joyful',
  'welcoming',
  'confident',
] as const;
export type AvatarPreset = (typeof AVATAR_PRESETS)[number];

export const AVATAR_PHOTO_MAX_BYTES = 200 * 1024;
export const AVATAR_PHOTO_DATA_URL_PREFIX = 'data:image/jpeg;base64,';
export const AVATAR_PHOTO_MAX_DATA_URL_LENGTH =
  AVATAR_PHOTO_DATA_URL_PREFIX.length +
  4 * Math.ceil(AVATAR_PHOTO_MAX_BYTES / 3);

export function isValidAvatarPhotoDataUrl(value: string): boolean {
  if (
    !value.startsWith(AVATAR_PHOTO_DATA_URL_PREFIX) ||
    value.length > AVATAR_PHOTO_MAX_DATA_URL_LENGTH
  ) {
    return false;
  }

  const encoded = value.slice(AVATAR_PHOTO_DATA_URL_PREFIX.length);
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    return false;
  }

  const bytes = Buffer.from(encoded, 'base64');
  return (
    bytes.length >= 3 &&
    bytes.length <= AVATAR_PHOTO_MAX_BYTES &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  );
}

@Schema({ _id: false })
export class AgroPlus {
  @Prop({ type: Boolean, default: false })
  active: boolean;
  @Prop({ type: Date, required: false })
  activatedAt?: Date;
}

@Schema({ _id: false })
export class Preferences {
  @Prop({ type: Boolean, default: true })
  ordersNotification: boolean;

  @Prop({ type: Boolean, default: true })
  promotionsNotification: boolean;
}
@Schema({ _id: false })
export class PasswordReset {
  @Prop({
    type: String,
    required: true,
    match: /^[a-f0-9]{64}$/,
  })
  tokenHash: string;

  @Prop({ type: Date, required: true })
  expiresAt: Date;
}

@Schema({ _id: true })
export class Address {
  _id: Types.ObjectId;

  @Prop({ type: String, required: true, trim: true })
  fullName: string;
  @Prop({ type: String, required: true, trim: true, match: /^\d{8}$/ })
  cep: string;
  @Prop({ type: String, required: true, trim: true })
  address: string;
  @Prop({ type: String, required: true, trim: true })
  number: string;
  @Prop({ type: String, required: true, trim: true })
  neighborhood: string;
  @Prop({ type: String, required: true, trim: true })
  city: string;
  @Prop({
    type: String,
    required: true,
    trim: true,
    uppercase: true,
    match: /^[A-Z]{2}$/,
  })
  state: string;
  @Prop({ type: String, required: false, trim: true })
  complement?: string;
  @Prop({ type: String, required: false, trim: true })
  referencePoint?: string;
}

export const AgroPlusSchema = SchemaFactory.createForClass(AgroPlus);
export const AddressSchema = SchemaFactory.createForClass(Address);
export const PreferencesSchema = SchemaFactory.createForClass(Preferences);
export const PasswordResetSchema = SchemaFactory.createForClass(PasswordReset);

@Schema({ timestamps: true })
export class User {
  @Prop({ type: String, required: true, trim: true })
  name: string;

  @Prop({
    type: String,
    required: true,
    trim: true,
    unique: true,
    lowercase: true,
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    maxlength: 254,
  })
  email: string;

  @Prop({ type: String, required: false, select: false })
  passwordHash?: string;

  @Prop({
    type: String,
    required: false,
    trim: true,
    unique: true,
    sparse: true,
  })
  googleId?: string;

  @Prop({
    type: PasswordResetSchema,
    required: false,
    select: false,
  })
  passwordReset?: PasswordReset;

  @Prop({
    type: String,
    required: false,
    select: false,
    match: /^[a-f0-9]{64}$/,
  })
  refreshTokenHash?: string;

  @Prop({ type: Date, required: false, select: false })
  refreshTokenExpiresAt?: Date;

  @Prop({ type: String, default: 'USER', enum: USER_ROLES })
  role: UserRole;

  @Prop({
    type: String,
    match: /^data:image\/jpeg;base64,/,
    select: false,
    maxlength: AVATAR_PHOTO_MAX_DATA_URL_LENGTH,
    validate: {
      validator: isValidAvatarPhotoDataUrl,
      message: 'A foto deve ser JPEG e ter no máximo 200 KB',
    },
  })
  avatarPhoto?: string;

  @Prop({ type: String, enum: AVATAR_PRESETS, default: 'farmer' })
  avatarPreset: AvatarPreset;

  @Prop({ type: PreferencesSchema, required: false, default: () => ({}) })
  notificationPreferences?: Preferences;

  @Prop({
    type: [AddressSchema],
    required: false,
    default: () => [],
    validate: {
      validator: (addresses: Address[]) => addresses.length <= 5,
      message: 'Máximo de 5 endereços permitidos',
    },
  })
  addresses?: Address[];

  @Prop({ type: AgroPlusSchema, required: false, default: () => ({}) })
  agroPlus?: AgroPlus;

  @Prop({
    type: [{ type: SchemaTypes.ObjectId, ref: 'Product' }],
    required: false,
    default: [],
  })
  favorites: Types.ObjectId[];
}

export const UserSchema = SchemaFactory.createForClass(User);
