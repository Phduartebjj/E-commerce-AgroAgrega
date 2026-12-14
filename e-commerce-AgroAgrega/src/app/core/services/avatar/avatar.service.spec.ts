import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { Auth } from '@core/services/auth/auth.service';
import { AvatarService } from './avatar.service';

describe('AvatarService', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: Auth,
          useValue: {
            currentUserId: signal<string | null>('user-1'),
            getId: () => 'user-1',
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const createService = (data: { avatarPreset: string; avatarPhoto?: string } = { avatarPreset: 'farmer' }) => {
    const service = TestBed.inject(AvatarService);
    TestBed.tick();
    const request = http.expectOne((item) => item.url.endsWith('/users/me/avatar'));
    expect(request.request.method).toBe('GET');
    request.flush({ success: true, data });
    return service;
  };

  it('should use the producer avatar by default', () => {
    const service = createService();
    expect(service.selectedAvatar().id).toBe('farmer');
  });

  it('should save and expose the selected avatar', () => {
    const service = createService();
    service.selectAvatar('sunglasses');
    const request = http.expectOne((item) => item.url.endsWith('/users/me/avatar'));
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ avatarPreset: 'sunglasses', avatarPhoto: null });
    request.flush({ success: true, data: { avatarPreset: 'sunglasses' } });
    expect(service.selectedAvatar().id).toBe('sunglasses');
  });

  it('should restore a saved mascot selection', () => {
    const service = createService({ avatarPreset: 'waving' });
    expect(service.selectedAvatar().image).toBe('assets/images/avatars/waving.png');
    expect(service.isSelected('waving')).toBe(true);
  });

  it('should fall back to the producer when a saved avatar is no longer available', () => {
    const service = createService({ avatarPreset: 'waving-full' });
    expect(service.selectedAvatar().id).toBe('farmer');
    expect(service.selectedAvatar().image).toBe('assets/images/avatars/farmer.png');
  });

  it('should restore a saved photo and clear it when choosing an avatar', () => {
    const service = createService({ avatarPreset: 'farmer', avatarPhoto: 'data:image/jpeg;base64,photo' });
    expect(service.customPhoto()).toBe('data:image/jpeg;base64,photo');
    expect(service.isSelected('farmer')).toBe(false);
    service.selectAvatar('sunglasses');
    http.expectOne((item) => item.url.endsWith('/users/me/avatar')).flush({
      success: true,
      data: { avatarPreset: 'sunglasses' },
    });
    expect(service.customPhoto()).toBeNull();
    expect(service.isSelected('sunglasses')).toBe(true);
  });

  it('should isolate photos by account and clear them from view on logout', () => {
    const service = createService({ avatarPreset: 'farmer', avatarPhoto: 'data:image/jpeg;base64,one' });
    const auth = TestBed.inject(Auth);
    expect(service.customPhoto()).toBe('data:image/jpeg;base64,one');
    auth.currentUserId.set('user-2');
    TestBed.tick();
    http.expectOne((item) => item.url.endsWith('/users/me/avatar')).flush({
      success: true,
      data: { avatarPreset: 'farmer', avatarPhoto: 'data:image/jpeg;base64,two' },
    });
    expect(service.customPhoto()).toBe('data:image/jpeg;base64,two');
    auth.currentUserId.set(null);
    TestBed.tick();
    expect(service.customPhoto()).toBeNull();
  });

  it('should reject unsupported and oversized files before reading them', async () => {
    const service = createService();
    await expect(
      service.selectPhoto(new File(['x'], 'file.svg', { type: 'image/svg+xml' })),
    ).rejects.toThrow('Escolha uma imagem');
    const large = new File(['x'], 'large.png', { type: 'image/png' });
    Object.defineProperty(large, 'size', { value: 11 * 1024 * 1024 });
    await expect(service.selectPhoto(large)).rejects.toThrow('10 MB');
  });

  it('should report an API failure when saving a photo', async () => {
    const service = createService();
    vi.spyOn(
      service as unknown as { preparePhoto: (file: File) => Promise<string> },
      'preparePhoto',
    ).mockResolvedValue('data:image/jpeg;base64,test');
    const saving = service.selectPhoto(new File(['x'], 'photo.png', { type: 'image/png' }));
    await Promise.resolve();
    http.expectOne((item) => item.url.endsWith('/users/me/avatar')).error(new ProgressEvent('error'));
    await expect(saving).rejects.toThrow('Não foi possível salvar');
    expect(service.customPhoto()).toBeNull();
  });
});
