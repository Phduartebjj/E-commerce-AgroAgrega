import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';

import { AuthApiService } from '@core/services/auth/auth-api.service';
import { ResetPassword } from './reset-password';

describe('ResetPassword', () => {
  let component: ResetPassword;
  let fixture: ComponentFixture<ResetPassword>;
  let queryParams: URLSearchParams;

  const authApiMock = {
    resetPassword: vi.fn(),
  };

  const submitEvent = () =>
    ({ preventDefault: vi.fn() }) as unknown as SubmitEvent;

  const validToken = 'a'.repeat(64);

  beforeEach(async () => {
    authApiMock.resetPassword.mockReset();
    authApiMock.resetPassword.mockReturnValue(
      of({ success: true, data: { message: 'Senha redefinida.' } }),
    );

    queryParams = new URLSearchParams();

    await TestBed.configureTestingModule({
      imports: [ResetPassword],
      providers: [
        provideRouter([]),
        { provide: AuthApiService, useValue: authApiMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: queryParams,
            },
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ResetPassword);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('deve validar senha e confirmação', () => {
    component.onSubmit(submitEvent());
    expect(component.passwordError()).toBe('Informe uma nova senha.');

    component.resetForm.controls.password.setValue('1234567');
    component.resetForm.controls.passwordConfirmation.setValue('1234567');
    component.onSubmit(submitEvent());

    expect(component.passwordError()).toBe(
      'A senha deve ter pelo menos 8 caracteres.',
    );

    component.resetForm.controls.password.setValue('AgroSenha123!');
    component.resetForm.controls.passwordConfirmation.setValue('SenhaAgro123!');
    component.onSubmit(submitEvent());

    expect(component.passwordConfirmationError()).toBe(
      'As senhas precisam ser iguais.',
    );

    expect(authApiMock.resetPassword).not.toHaveBeenCalled();
  });

  it('deve rejeitar senhas sem os requisitos de complexidade', () => {
    const weakPasswords = [
      'agrosenha123!',
      'AGROSENHA123!',
      'AgroSenha!!',
      'AgroSenha123',
    ];

    for (const password of weakPasswords) {
      component.resetForm.controls.password.setValue(password);
      component.resetForm.controls.passwordConfirmation.setValue(password);

      component.onSubmit(submitEvent());

      expect(component.passwordError()).toBe(
        'A senha deve conter letra maiúscula, letra minúscula, número e caractere especial.',
      );
    }

    expect(authApiMock.resetPassword).not.toHaveBeenCalled();
  });

  it('não deve enviar a solicitação sem um token válido', () => {
    component.resetForm.setValue({
      password: 'NovaSenha123!',
      passwordConfirmation: 'NovaSenha123!',
    });

    component.onSubmit(submitEvent());

    expect(component.resetError()).toContain('Link de recuperação inválido');
    expect(authApiMock.resetPassword).not.toHaveBeenCalled();
  });

  it('deve enviar o token e a senha à API', () => {
    queryParams.set('token', validToken);

    component.resetForm.setValue({
      password: 'NovaSenha123!',
      passwordConfirmation: 'NovaSenha123!',
    });

    component.onSubmit(submitEvent());

    expect(authApiMock.resetPassword).toHaveBeenCalledWith(
      validToken,
      'NovaSenha123!',
    );
    expect(component.submitted()).toBe(true);
    expect(component.submitting()).toBe(false);
  });

  it('deve apresentar erro quando a API rejeitar a redefinição', () => {
    queryParams.set('token', validToken);

    authApiMock.resetPassword.mockReturnValue(
      throwError(() => new Error('Token expirado')),
    );

    component.resetForm.setValue({
      password: 'NovaSenha123!',
      passwordConfirmation: 'NovaSenha123!',
    });

    component.onSubmit(submitEvent());

    expect(component.submitted()).toBe(false);
    expect(component.submitting()).toBe(false);
    expect(component.resetError()).toContain(
      'O link pode ter expirado',
    );
  });

  it('deve preservar os controles de interação e limpeza de erros', () => {
    component.togglePassword();
    component.togglePasswordConfirmation();

    expect(component.showPassword()).toBe(true);
    expect(component.showPasswordConfirmation()).toBe(true);

    component.resetError.set('Erro de teste');
    component.clearErrors();

    expect(component.resetError()).toBe('');
    expect(component.passwordError()).toBe('');
    expect(component.passwordConfirmationError()).toBe('');
  });
});
