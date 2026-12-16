import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { vi } from 'vitest';
import { TestBed } from '@angular/core/testing';

import { Auth } from '@core/services/auth/auth.service';
import { environment } from '../../../../environments/environment';
import { AvatarService } from './avatar.service';

// Verifica o avatar padrão e a persistência do avatar escolhido.
describe('AvatarService', () => {
  let http: HttpTestingController;
  const apiUrl = environment.apiUrl.replace(/\/+$/, '');
  const getProfile = { method: 'GET', url: `${apiUrl}/auth/me` };
  const updateProfile = { method: 'PATCH', url: `${apiUrl}/users/me` };
  const photo = 'data:image/jpeg;base64,/9j/';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: Auth,
          useValue: {
            currentUserId: signal<string | null>('user-1'),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function loadProfile(avatarPreset: string, avatarPhoto?: string) {
    http.expectOne(getProfile).flush({ success: true, data: { avatarPreset, avatarPhoto } });
  }

  it('should use the producer avatar by default', () => {
    TestBed.inject(Auth).currentUserId.set(null);
    const service = TestBed.inject(AvatarService);
    TestBed.tick();

    expect(service.selectedAvatar().id).toBe('farmer');
  });

  it('does not let a late profile response overwrite a saved selection', async () => {
    const service = TestBed.inject(AvatarService);
    TestBed.tick();

    const saving = service.selectAvatar('sunglasses');
    http.expectOne(updateProfile).flush({ success: true, data: { avatarPreset: 'sunglasses' } });
    await saving;
    loadProfile('waving');

    expect(service.selectedAvatar().id).toBe('sunglasses');
  });

  it('should restore a saved mascot selection', () => {
    const service = TestBed.inject(AvatarService);
    TestBed.tick();
    loadProfile('waving');

    expect(service.selectedAvatar().image).toBe('assets/images/avatars/waving.png');
    expect(service.isSelected('waving')).toBe(true);
  });

  it('should fall back to the producer when a saved avatar is no longer available', () => {
    const service = TestBed.inject(AvatarService);
    TestBed.tick();
    loadProfile('waving-full');

    expect(service.selectedAvatar().id).toBe('farmer');
    expect(service.selectedAvatar().image).toBe('assets/images/avatars/farmer.png');
  });

  it('should restore a saved photo and clear it when choosing an avatar', async () => {
    const service = TestBed.inject(AvatarService);
    TestBed.tick();
    loadProfile('farmer', photo);
    expect(service.customPhoto()).toBe(photo);
    expect(service.isSelected('farmer')).toBe(false);
    const saving = service.selectAvatar('sunglasses');
    const request = http.expectOne(updateProfile);
    expect(request.request.body).toEqual({ avatarPreset: 'sunglasses' });
    request.flush({ success: true, data: { avatarPreset: 'sunglasses' } });
    await saving;
    expect(service.customPhoto()).toBeNull();
    expect(service.isSelected('sunglasses')).toBe(true);
  });

  it('ignores pending updates from the previous account and clears photos on logout', async () => {
    const service = TestBed.inject(AvatarService);
    const auth = TestBed.inject(Auth);
    TestBed.tick();
    loadProfile('farmer');
    const saving = service.selectAvatar('waving');
    const previous = http.expectOne(updateProfile);
    auth.currentUserId.set('user-2');
    TestBed.tick();
    loadProfile('farmer', photo);
    previous.flush({ success: true, data: { avatarPreset: 'waving' } });
    await saving;
    expect(service.customPhoto()).toBe(photo);
    auth.currentUserId.set(null);
    TestBed.tick();
    expect(service.customPhoto()).toBeNull();
  });

  it('should reject unsupported and oversized files before reading them', async () => {
    const service = TestBed.inject(AvatarService);
    await expect(
      service.selectPhoto(new File(['x'], 'file.svg', { type: 'image/svg+xml' })),
    ).rejects.toThrow('Escolha uma imagem');
    const large = new File(['x'], 'large.png', { type: 'image/png' });
    Object.defineProperty(large, 'size', { value: 11 * 1024 * 1024 });
    await expect(service.selectPhoto(large)).rejects.toThrow('10 MB');
  });

  async function startUpload() {
    const service = TestBed.inject(AvatarService);
    TestBed.tick();
    loadProfile('waving');
    vi.spyOn(
      service as unknown as { preparePhoto: (file: File) => Promise<string> },
      'preparePhoto',
    ).mockResolvedValue(photo);
    const saving = service.selectPhoto(new File(['x'], 'photo.png', { type: 'image/png' }));
    await Promise.resolve();
    return { service, saving, request: http.expectOne(updateProfile) };
  }

  it('sends only the prepared JPEG and displays it after the API confirms the update', async () => {
    const { service, saving, request } = await startUpload();
    expect(request.request.body).toEqual({ avatarPhoto: photo });
    expect(service.customPhoto()).toBeNull();
    request.flush({ success: true, data: { avatarPreset: 'waving', avatarPhoto: photo } });
    await saving;
    expect(service.customPhoto()).toBe(photo);
  });

  it('should keep the previous selection when photo storage fails', async () => {
    const { service, saving, request } = await startUpload();
    request.error(new ProgressEvent('error'));
    await expect(saving).rejects.toThrow('Não foi possível salvar');
    expect(service.isSelected('waving')).toBe(true);
    expect(service.customPhoto()).toBeNull();
  });
});
