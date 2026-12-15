import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { AuthApiService } from '@core/services/auth/auth-api.service';
import { Auth } from '@core/services/auth/auth.service';

@Component({
  selector: 'app-admin-login',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class AdminLoginComponent {
  email = '';
  senha = '';
  erro = '';
  submitting = false;

  private readonly authApi = inject(AuthApiService);
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  onSubmit(): void {
    if (this.submitting) return;

    const email = this.email.trim().toLowerCase();
    const password = this.senha;

    if (!email || !password) {
      this.erro = 'Informe o e-mail e a senha.';
      return;
    }

    this.erro = '';
    this.submitting = true;

    this.authApi.login(email, password).subscribe({
      next: ({ data }) => {
        this.submitting = false;

        if (data.user.role !== 'ADMIN') {
          this.erro = 'Esta conta não possui permissão de administrador.';
          return;
        }

        this.auth.setApiSession(data.accessToken, data.user, false);
        this.router.navigateByUrl('/admin');
      },
      error: (error: unknown) => {
        this.submitting = false;

        const response = error as {
          error?: { error?: { message?: string } };
        };

        this.erro =
          response.error?.error?.message ??
          'Não foi possível autenticar. Confira suas credenciais.';
      },
    });
  }
}
