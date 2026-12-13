import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { PasswordRecoveryService } from '@core/services/auth/password-recovery.service';
import { ForgotPassword } from './forgot-password';

const recoveryMock = {
  requestPasswordReset: vi.fn(),
};

describe('ForgotPassword', () => {
  let component: ForgotPassword;
  let fixture: ComponentFixture<ForgotPassword>;

  beforeEach(async () => {
    recoveryMock.requestPasswordReset.mockReset();
    recoveryMock.requestPasswordReset.mockReturnValue(
      of({
        success: true,
        data: { message: 'Solicitação recebida.' },
      }),
    );

    await TestBed.configureTestingModule({
      imports: [ForgotPassword],
      providers: [
        provideRouter([]),
        {
          provide: PasswordRecoveryService,
          useValue: recoveryMock,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ForgotPassword);
    component = fixture.componentInstance;

    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('envia o e-mail normalizado para a API e apresenta confirmação', () => {
    component.forgotPasswordForm.controls.email.setValue(' TESTE@AGRO.COM ');

    component.onSubmit({
      preventDefault: vi.fn(),
    } as unknown as SubmitEvent);

    expect(recoveryMock.requestPasswordReset).toHaveBeenCalledOnce();
    expect(recoveryMock.requestPasswordReset).toHaveBeenCalledWith('teste@agro.com');

    expect(component.submitted()).toBe(true);
    expect(component.isSubmitting()).toBe(false);
  });
});
