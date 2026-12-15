import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi, beforeEach } from 'vitest';

import { AuthApiService } from '@core/services/auth/auth-api.service';
import { ForgotPassword } from './forgot-password';

describe('ForgotPassword', () => {
  let component: ForgotPassword;
  let fixture: ComponentFixture<ForgotPassword>;

  const authApiMock = {
    requestPasswordRecovery: vi.fn(),
  };

  beforeEach(async () => {
    authApiMock.requestPasswordRecovery.mockReset();

    authApiMock.requestPasswordRecovery.mockReturnValue(
      of({
        success: true,
        data: {
          message: 'Solicitação processada.',
        },
      }),
    );

    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [
        provideRouter([]),
        {
          provide: AuthApiService,
          useValue: authApiMock,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ForgotPassword);
    component = fixture.componentInstance;

    await fixture.whenStable();
  });

  it('deve criar o componente', () => {
    expect(component).toBeTruthy();
  });

  it('deve normalizar o email e solicitar recuperação pela API', () => {
    const event = {
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent;

    component.forgotPasswordForm.controls.email.setValue(' CLIENTE @Example.com ');

    component.onSubmit(event);

    expect(event.preventDefault).toHaveBeenCalled();

    expect(authApiMock.requestPasswordRecovery).toHaveBeenCalledWith('cliente@example.com');

    expect(component.email).toBe('cliente@example.com');
    expect(component.submitted()).toBe(true);
  });

  it('deve rejeitar email inválido sem chamar a API', () => {
    const event = {
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent;

    component.forgotPasswordForm.controls.email.setValue('email-invalido');

    component.onSubmit(event);

    expect(component.emailError()).toBe('Informe um e-mail válido.');
    expect(authApiMock.requestPasswordRecovery).not.toHaveBeenCalled();
    expect(component.submitted()).toBe(false);
  });

  it('não deve confirmar a solicitação quando a API falhar', () => {
    authApiMock.requestPasswordRecovery.mockReturnValue(
      throwError(() => new Error('API indisponível')),
    );

    const event = {
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent;

    component.forgotPasswordForm.controls.email.setValue('cliente@example.com');

    component.onSubmit(event);

    expect(authApiMock.requestPasswordRecovery).toHaveBeenCalledWith('cliente@example.com');

    expect(component.submitted()).toBe(false);
  });
});
