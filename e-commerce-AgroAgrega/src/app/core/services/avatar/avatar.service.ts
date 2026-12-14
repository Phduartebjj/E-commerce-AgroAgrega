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
  private readonly url = `${environment.apiUrl}/users/me/avatar`;

  readonly options = AVATAR_OPTIONS;
  readonly customPhoto = this.photo.asReadonly();

  readonly selectedAvatar = computed(
    () => this.options.find((avatar) => avatar.id === this.selectedId()) ?? this.options[0],
  );

  constructor() {
    effect(() => {
      const userId = this.auth.currentUserId();
      this.selectionVersion++;
      this.selectedId.set(this.defaultAvatar);
      this.photo.set(null);
      if (userId) this.load();
    });
  }

  isSelected(avatarId: AvatarId): boolean {
    return !this.photo() && this.selectedId() === avatarId;
  }

  selectAvatar(avatarId: AvatarId): void {
    if (!this.options.some((avatar) => avatar.id === avatarId)) {
      return;
    }

    const previous = this.selectedId();
    const previousPhoto = this.photo();
    this.selectionVersion++;
    this.selectedId.set(avatarId);
    this.photo.set(null);
    this.http.patch(`${this.url}`, { avatarPreset: avatarId, avatarPhoto: null }).subscribe({
      error: () => {
        this.selectedId.set(previous);
        this.photo.set(previousPhoto);
      },
    });
  }

  async selectPhoto(file: File): Promise<void> {
    if (!/^image\/(jpeg|png|webp|gif|avif|bmp)$/i.test(file.type)) {
      throw new Error('Escolha uma imagem JPG, PNG, WebP, GIF, AVIF ou BMP.');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('A imagem deve ter no máximo 10 MB.');
    }
    const userId = this.auth.currentUserId() || this.auth.getId();
    if (!this.browser || !userId) {
      throw new Error('Entre na sua conta para escolher uma foto.');
    }
    const version = ++this.selectionVersion;
    const photo = await this.preparePhoto(file);
    if (
      version !== this.selectionVersion ||
      userId !== (this.auth.currentUserId() || this.auth.getId())
    ) {
      return;
    }
    try {
      await firstValueFrom(
        this.http.patch(`${this.url}`, { avatarPhoto: photo }).pipe(),
      );
    } catch {
      throw new Error(
        'Não foi possível salvar a foto. Tente novamente.',
      );
    }
    this.photo.set(photo);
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

  private load(): void {
    this.http.get<ApiSuccessResponse<{ avatarPreset: AvatarId; avatarPhoto?: string }>>(this.url)
      .subscribe(({ data }) => {
        this.selectedId.set(this.options.some((item) => item.id === data.avatarPreset) ? data.avatarPreset : this.defaultAvatar);
        this.photo.set(data.avatarPhoto?.startsWith('data:image/jpeg;base64,') ? data.avatarPhoto : null);
      });
  }
}
