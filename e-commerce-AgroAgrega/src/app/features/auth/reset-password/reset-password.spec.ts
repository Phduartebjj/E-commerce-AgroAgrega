import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PasswordRecoveryService } from '@core/services/auth/password-recovery.service';
import { ResetPassword } from './reset-password';

const recoveryMock = {
  resetPassword: vi.fn(),
};

describe('ResetPassword', () => {
  let component: ResetPassword;
  let fixture: ComponentFixture<ResetPassword>;
  let recoveryToken: string | null;

  beforeEach(async () => {
    recoveryToken = 'a'.repeat(64);

    recoveryMock.resetPassword.mockReset();
    recoveryMock.resetPassword.mockReturnValue(
      of({
        success: true,
        data: { message: 'Senha redefinida com sucesso.' },
      }),
    );

    await TestBed.configureTestingModule({
      imports: [ResetPassword],
      providers: [
        provideRouter([]),
        {
          provide: PasswordRecoveryService,
          useValue: recoveryMock,
        },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              queryParamMap: {
                get: (key: string) => (key === 'token' ? recoveryToken : null),
              },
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
    const event = {
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent;

    component.onSubmit(event);

    expect(component.passwordError()).toBe('Informe uma nova senha.');

    component.resetForm.setValue({
      password: '1234567',
      passwordConfirmation: '1234567',
    });

    component.onSubmit(event);

    expect(component.passwordError()).toBe('A senha deve ter pelo menos 8 caracteres.');

    component.resetForm.setValue({
      password: '12345678',
      passwordConfirmation: '87654321',
    });

    component.onSubmit(event);

    expect(component.passwordConfirmationError()).toBe('As senhas precisam ser iguais.');
  });

  it('deve rejeitar a ausência do token de recuperação', () => {
    recoveryToken = null;

    component.resetForm.setValue({
      password: 'NovaSenha123',
      passwordConfirmation: 'NovaSenha123',
    });

    component.onSubmit({
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent);

    expect(component.resetError()).toContain('inválido ou expirou');

    expect(recoveryMock.resetPassword).not.toHaveBeenCalled();
    expect(component.submitted()).toBe(false);
  });

  it('deve enviar o token e a nova senha para a API', () => {
    component.resetForm.setValue({
      password: 'NovaSenha123',
      passwordConfirmation: 'NovaSenha123',
    });

    component.onSubmit({
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent);

    expect(recoveryMock.resetPassword).toHaveBeenCalledOnce();

    expect(recoveryMock.resetPassword).toHaveBeenCalledWith('a'.repeat(64), 'NovaSenha123');

    expect(component.submitted()).toBe(true);
    expect(component.isSubmitting()).toBe(false);
  });

  it('deve apresentar erro quando a API rejeitar a redefinição', () => {
    recoveryMock.resetPassword.mockReturnValueOnce(throwError(() => new Error('Token expirado')));

    component.resetForm.setValue({
      password: 'NovaSenha123',
      passwordConfirmation: 'NovaSenha123',
    });

    component.onSubmit({
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent);

    expect(component.resetError()).toContain('O link pode ter expirado');

    expect(component.submitted()).toBe(false);
    expect(component.isSubmitting()).toBe(false);
  });
});
