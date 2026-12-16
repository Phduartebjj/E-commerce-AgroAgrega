import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Register } from './register';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Auth } from '@core/services/auth/auth.service';
import { AuthApiService } from '@core/services/auth/auth-api.service';
import { of, throwError } from 'rxjs';

// Verifica a validação, a confirmação de senha e o cadastro de usuários.
describe('Register', () => {
  let component: Register;
  let fixture: ComponentFixture<Register>
  const authMock = { setApiSession: vi.fn() };
  const authApiMock = { register: vi.fn() };
  const apiUser = {
    id: 'user-1',
    name: 'Cliente AgroAgrega',
    email: 'cliente@example.com',
    role: 'USER' as const,
    avatarPreset: 'farmer',
  };

  beforeEach(async () => {
    authMock.setApiSession.mockReset();
    authApiMock.register.mockReset();
    await TestBed.configureTestingModule({
      imports: [Register],
      providers: [
        provideRouter([{ path: 'login', component: Register }]),
        { provide: Auth, useValue: authMock },
        { provide: AuthApiService, useValue: authApiMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Register);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('deve exibir erros quando o formulário está inválido', () => {
    component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

    expect(component.nameError()).toBe('Informe seu nome completo.');
    expect(component.emailError()).toBe('Informe seu e-mail.');
    expect(component.passwordError()).toBe('Informe sua senha.');
    expect(component.passwordConfirmationError()).toBe('Confirme sua senha.');
  });

  it('deve rejeitar senhas diferentes e cadastro recusado', () => {
    component.registerForm.setValue({
      name: 'Cliente AgroAgrega',
      email: 'cliente@example.com',
      password: 'AgroSenha123!',
      passwordConfirmation: 'SenhaAgro123!',
      terms: true,
    });
    component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);
    expect(component.passwordConfirmationError()).toBe('As senhas precisam ser iguais.');

    component.registerForm.controls.passwordConfirmation.setValue('AgroSenha123!');
    authApiMock.register.mockReturnValue(
      throwError(() => ({ error: { error: { message: 'E-mail já cadastrado.' } } })),
    );
    component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);
    expect(component.registerError()).toBe('E-mail já cadastrado.');
    expect(authMock.setApiSession).not.toHaveBeenCalled();
  });

  it('deve rejeitar senhas com menos de 8 caracteres', () => {
    component.registerForm.controls.password.setValue('1234567');
    component.registerForm.controls.passwordConfirmation.setValue('1234567');

    component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

    expect(component.passwordError()).toBe('A senha deve ter pelo menos 8 caracteres.');
    expect(authApiMock.register).not.toHaveBeenCalled();
  });

  it('deve rejeitar senhas sem os requisitos de complexidade', () => {
    const weakPasswords = [
      'agrosenha123!',
      'AGROSENHA123!',
      'AgroSenha!!',
      'AgroSenha123',
    ];

    for (const password of weakPasswords) {
      component.registerForm.controls.password.setValue(password);
      component.registerForm.controls.passwordConfirmation.setValue(password);

      component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

      expect(component.passwordError()).toBe(
        'A senha deve conter letra maiúscula, letra minúscula, número e caractere especial.',
      );
    }

    expect(authApiMock.register).not.toHaveBeenCalled();
  });

  it('deve sanitizar e registrar dados válidos', () => {
    component.registerForm.setValue({
      name: '  Cliente AgroAgrega  ',
      email: 'CLIENTE@EXAMPLE.COM',
      password: ' AgroSenha123! ',
      passwordConfirmation: ' AgroSenha123! ',
      terms: true,
    });
    authApiMock.register.mockReturnValue(
      of({ success: true, data: { accessToken: 'api-access-token', user: apiUser } }),
    );

    component.onSubmit({ preventDefault: vi.fn() } as unknown as SubmitEvent);

    expect(authApiMock.register).toHaveBeenCalledWith(
      'Cliente AgroAgrega',
      'cliente@example.com',
      'AgroSenha123!',
    );
    expect(authMock.setApiSession).toHaveBeenCalledWith('api-access-token', apiUser);
    expect(component.submitted()).toBe(true);
  });
});
