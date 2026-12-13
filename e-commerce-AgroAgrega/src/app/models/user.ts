export interface UserModel {
  id: string;
  name: string;
  email: string;
  password: string;
}

export interface UserTokenModel {
  id: string;
  name: string;
  email: string;
}

export type UserRoleModel = 'USER' | 'ADMIN' | 'SELLER';

export interface ApiUserModel extends UserTokenModel {
  role: UserRoleModel;
  avatarPreset: string;
}
