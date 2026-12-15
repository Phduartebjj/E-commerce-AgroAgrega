import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminComponent } from './admin';
import { ProductService } from '@core/services/product/product.service';
import { AuthAdminService } from '@core/services/auth/auth-admin.service';
import { AdminOrdersApiService } from '@core/services/order/admin-orders-api.service';
import { vi } from 'vitest';
import { of } from 'rxjs';

const adminOrdersApiMock = {
  listOrders: vi.fn(),
  updateStatus: vi.fn(),
};

// Verifica a criação da área administrativa, a alteração de senha e as
// operações CRUD de produtos via API (somente administrador).
describe('AdminComponent', () => {
  beforeEach(async () => {
    adminOrdersApiMock.listOrders.mockReset();
    adminOrdersApiMock.listOrders.mockReturnValue(of({ items: [], total: 0, page: 1, limit: 20 }));
    adminOrdersApiMock.updateStatus.mockReset();
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    await TestBed.configureTestingModule({
      imports: [AdminComponent],
      providers: [
        provideRouter([]),
        ProductService,
        AuthAdminService,
        { provide: AdminOrdersApiService, useValue: adminOrdersApiMock },
      ],
    }).compileComponents();
  });

  it('should create', () => {
    const fixture = TestBed.createComponent(AdminComponent);
    const component = fixture.componentInstance;
    expect(component).toBeTruthy();
  });

  it('carrega pedidos reais e atualiza status pela API da T26', () => {
    const apiOrder = {
      _id: 'order-api-1',
      status: 'PENDING' as const,
      createdAt: '2026-12-14T12:00:00.000Z',
      totalCents: 12500,
      items: [{ quantity: 2 }],
      shippingAddress: { fullName: 'Cliente da API' },
    };

    adminOrdersApiMock.listOrders.mockReturnValue(
      of({ items: [apiOrder], total: 1, page: 1, limit: 20 }),
    );

    const fixture = TestBed.createComponent(AdminComponent);
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(component.orders()).toEqual([
      {
        id: 'order-api-1',
        customerName: 'Cliente da API',
        date: new Date('2026-12-14T12:00:00.000Z'),
        total: 125,
        status: 'pending',
        itemsCount: 2,
      },
    ]);

    adminOrdersApiMock.updateStatus.mockReturnValue(of({ ...apiOrder, status: 'CONFIRMED' }));
    adminOrdersApiMock.listOrders.mockReturnValue(
      of({
        items: [{ ...apiOrder, status: 'CONFIRMED' }],
        total: 1,
        page: 1,
        limit: 20,
      }),
    );

    component.updateOrderStatus(component.orders()[0], 'processing');

    expect(adminOrdersApiMock.updateStatus).toHaveBeenCalledWith('order-api-1', 'CONFIRMED');
    expect(component.orders()[0].status).toBe('processing');
  });

  it('should open and save password modal with valid data', () => {
    const fixture = TestBed.createComponent(AdminComponent);
    const component = fixture.componentInstance;

    component.openPasswordModal();
    expect(component.showPasswordModal()).toBe(true);

    TestBed.inject(AuthAdminService).LoginAdmin('admin', 'admin');
    component.currentPassword.set('admin');
    component.newPassword.set('novaSenha123');
    component.confirmPassword.set('novaSenha123');

    component.savePassword();
    expect(component.showPasswordModal()).toBe(false);
    expect(TestBed.inject(AuthAdminService).LoginAdmin('admin', 'novaSenha123')).toBe(true);
    expect(TestBed.inject(AuthAdminService).LoginAdmin('admin', 'admin')).toBe(false);
  });

  it('cria, edita e exclui produtos via API', () => {
    const fixture = TestBed.createComponent(AdminComponent);
    const component = fixture.componentInstance;
    const productService = TestBed.inject(ProductService);

    const createdProduct = {
      id: 'prod-123',
      title: 'Produto QA',
      price: 50,
      category: 'Insumos' as const,
      description: '',
      images: [],
      rating: 0,
    };

    vi.spyOn(productService, 'createProductApi').mockReturnValue(of(createdProduct));
    vi.spyOn(productService, 'updateProductApi').mockReturnValue(
      of({ ...createdProduct, title: 'Produto editado', price: 75 }),
    );
    vi.spyOn(productService, 'deleteProductApi').mockReturnValue(of({ id: 'prod-123' }));

    // Criar
    component.productName.set('Produto QA');
    component.productPrice.set(50);
    component.addProduct();
    expect(productService.createProductApi).toHaveBeenCalled();

    // Editar
    component.editProduct(createdProduct);
    component.productName.set('Produto editado');
    component.productPrice.set(75);
    component.saveProduct();
    expect(productService.updateProductApi).toHaveBeenCalledWith(
      'prod-123',
      expect.objectContaining({ title: 'Produto editado', price: 75 }),
    );

    // Excluir
    component.deleteProduct('prod-123');
    expect(productService.deleteProductApi).toHaveBeenCalledWith('prod-123');
  });

  it('mantém as preferências de notificações ao reabrir o painel', () => {
    const component = TestBed.createComponent(AdminComponent).componentInstance;
    component.setNotificationPreference('orders', false);
    const reopened = TestBed.createComponent(AdminComponent).componentInstance;
    reopened.ngOnInit();
    expect(reopened.notificationPreferences()).toEqual({ orders: false, promotions: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });
});
