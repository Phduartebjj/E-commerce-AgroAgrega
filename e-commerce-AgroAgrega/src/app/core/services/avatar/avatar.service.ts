import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { computed, effect, inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { Auth } from '@core/services/auth/auth.service';
import type { ApiSuccessResponse } from '@core/models/api-response.model';
import { environment } from '../../../../environments/environment';

export interface AvatarOption {
  id: string;
  label: string;
  image: string;
}

const AVATAR_OPTIONS = [
  { id: 'farmer', label: 'Produtor', image: 'assets/images/avatars/farmer.png' },
  { id: 'waving', label: 'Boas-vindas', image: 'assets/images/avatars/waving.png' },
  { id: 'smiling', label: 'Sorridente', image: 'assets/images/avatars/smiling.png' },
  { id: 'thumbs-up', label: 'Positivo', image: 'assets/images/avatars/thumbs-up.png' },
  { id: 'pointing', label: 'Parceiro', image: 'assets/images/avatars/pointing.png' },
  { id: 'celebrating', label: 'Comemorando', image: 'assets/images/avatars/celebrating.png' },
  { id: 'thinking', label: 'Pensativo', image: 'assets/images/avatars/thinking.png' },
  { id: 'winking', label: 'Piscadinha', image: 'assets/images/avatars/winking.png' },
  { id: 'sunglasses', label: 'Estiloso', image: 'assets/images/avatars/sunglasses.png' },
  { id: 'joyful', label: 'Alegria', image: 'assets/images/avatars/joyful.png' },
  { id: 'welcoming', label: 'Acolhedor', image: 'assets/images/avatars/welcoming.png' },
  { id: 'confident', label: 'Confiante', image: 'assets/images/avatars/confident.png' },
] as const satisfies readonly AvatarOption[];

export type AvatarId = (typeof AVATAR_OPTIONS)[number]['id'];

type AvatarProfile = { avatarPreset: string; avatarPhoto?: string };
type ProfileResponse = ApiSuccessResponse<AvatarProfile>;

@Injectable({ providedIn: 'root' })
export class AvatarService {
  private readonly auth = inject(Auth);
  private readonly http = inject(HttpClient);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly browser = isPlatformBrowser(this.platformId);
  private readonly defaultAvatar: AvatarId = 'farmer';
  private readonly selectedId = signal<AvatarId>(this.defaultAvatar);
  private readonly photo = signal<string | null>(null);
  private selectionVersion = 0;
  private readonly apiUrl = environment.apiUrl.replace(/\/+$/, '');

  readonly options = AVATAR_OPTIONS;
  readonly customPhoto = this.photo.asReadonly();

  readonly selectedAvatar = computed(
    () => this.options.find((avatar) => avatar.id === this.selectedId()) ?? this.options[0],
  );

  constructor() {
    effect((onCleanup) => {
      const userId = this.auth.currentUserId();
      const version = ++this.selectionVersion;
      this.selectedId.set(this.defaultAvatar);
      this.photo.set(null);
      if (!userId || !this.browser) return;

      const request = this.http.get<ProfileResponse>(`${this.apiUrl}/auth/me`).subscribe({
        next: ({ data }) => {
          if (version === this.selectionVersion) this.applyProfile(data);
        },
        error: () => console.warn('Não foi possível carregar o avatar.'),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  isSelected(avatarId: AvatarId): boolean {
    return !this.photo() && this.selectedId() === avatarId;
  }

  async selectAvatar(avatarId: AvatarId): Promise<void> {
    if (!this.options.some((avatar) => avatar.id === avatarId)) {
      return;
    }

    await this.save(avatarId);
  }

  async selectPhoto(file: File): Promise<void> {
    if (!/^image\/(jpeg|png|webp|gif|avif|bmp)$/i.test(file.type)) {
      throw new Error('Escolha uma imagem JPG, PNG, WebP, GIF, AVIF ou BMP.');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('A imagem deve ter no máximo 10 MB.');
    }
    return this.save(file);
  }

  private async save(selection: AvatarId | File): Promise<void> {
    const userId = this.auth.currentUserId();
    if (!this.browser || !userId) {
      throw new Error('Entre na sua conta para escolher um avatar.');
    }
    const version = ++this.selectionVersion;
    const isCurrent = () =>
      version === this.selectionVersion && userId === this.auth.currentUserId();
    const body =
      typeof selection === 'string'
        ? { avatarPreset: selection }
        : { avatarPhoto: await this.preparePhoto(selection) };
    if (!isCurrent()) return;

    try {
      const { data } = await firstValueFrom(
        this.http.patch<ProfileResponse>(`${this.apiUrl}/users/me`, body),
      );
      if (isCurrent()) this.applyProfile(data);
    } catch {
      throw new Error('Não foi possível salvar a imagem do perfil. Tente novamente.');
    }
  }

  private async preparePhoto(file: File): Promise<string> {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () =>
          reject(new Error('Não foi possível abrir esta imagem. Escolha outra foto.'));
        image.src = url;
      });
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      if (!side) throw new Error('A imagem selecionada é inválida.');
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.min(side, 384);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Não foi possível preparar a foto. Tente novamente.');
      context.fillStyle = '#f0f7ee';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(
        image,
        (image.naturalWidth - side) / 2,
        (image.naturalHeight - side) / 2,
        side,
        side,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      return canvas.toDataURL('image/jpeg', 0.85);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private applyProfile({ avatarPreset, avatarPhoto }: AvatarProfile): void {
    const preset = this.options.find((option) => option.id === avatarPreset);
    this.selectedId.set(preset?.id ?? this.defaultAvatar);
    this.photo.set(avatarPhoto?.startsWith('data:image/jpeg;base64,') ? avatarPhoto : null);
  }
}
