import { Location } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { of, throwError } from 'rxjs';

import { AuthApiService } from '@core/services/auth/auth-api.service';
import { ResetPassword } from './reset-password';

describe('ResetPassword', () => {
  let component: ResetPassword;
  let fixture: ComponentFixture<ResetPassword>;
  let routeFragment: string | null;

  const authApiMock = {
    resetPassword: vi.fn(),
  };
  const locationMock = {
    path: vi.fn(),
    replaceState: vi.fn(),
  };

  const submitEvent = () =>
    ({ preventDefault: vi.fn() }) as unknown as SubmitEvent;

  const validToken = 'a'.repeat(64);

  const createComponent = (fragment = '') => {
    routeFragment = fragment;
    fixture = TestBed.createComponent(ResetPassword);
    component = fixture.componentInstance;
  };

  beforeEach(async () => {
    authApiMock.resetPassword.mockReset();
    authApiMock.resetPassword.mockReturnValue(
      of({ success: true, data: { message: 'Senha redefinida.' } }),
    );
    routeFragment = '';
    locationMock.path.mockReset();
    locationMock.path.mockReturnValue(
      '/E-commerce-AgroAgrega/reset-password?keep=yes',
    );
    locationMock.replaceState.mockReset();

    await TestBed.configureTestingModule({
      imports: [ResetPassword],
      providers: [
        provideRouter([]),
        { provide: AuthApiService, useValue: authApiMock },
        { provide: Location, useValue: locationMock },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              get fragment() {
                return routeFragment;
              },
            },
          },
        },
      ],
    }).compileComponents();
  });

  it('should create', () => {
    createComponent();
    expect(component).toBeTruthy();
  });

  it('deve validar senha e confirmação', () => {
    createComponent();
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
    createComponent();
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
    createComponent();
    component.resetForm.setValue({
      password: 'NovaSenha123!',
      passwordConfirmation: 'NovaSenha123!',
    });

    component.onSubmit(submitEvent());

    expect(component.resetError()).toContain('Link de recuperação inválido');
    expect(authApiMock.resetPassword).not.toHaveBeenCalled();
  });

  it('remove o fragmento da URL mesmo quando o token é inválido', () => {
    createComponent('token=token-invalido');

    expect(locationMock.replaceState).toHaveBeenCalledWith(
      '/E-commerce-AgroAgrega/reset-password?keep=yes',
    );
  });

  it('deve enviar o token e a senha à API', () => {
    createComponent(`token=${validToken}`);

    expect(locationMock.replaceState).toHaveBeenCalledWith(
      '/E-commerce-AgroAgrega/reset-password?keep=yes',
    );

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
    createComponent(`token=${validToken}`);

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
    createComponent();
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
