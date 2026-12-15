import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, finalize, of } from 'rxjs';
import { ProductService } from '@core/services/product/product.service';
import { ProductCategory, ProductModel } from '@models/product';
import { AuthAdminService } from '@core/services/auth/auth-admin.service';
import { Auth } from '@core/services/auth/auth.service';
import {
  AdminOrdersApiService,
  type AdminOrderApiRecord,
  type AdminOrderStatusApi,
} from '@core/services/order/admin-orders-api.service';

export type AdminTab = 'dashboard' | 'products' | 'orders' | 'clients' | 'settings';
export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

const API_STATUS_BY_UI: Record<OrderStatus, AdminOrderStatusApi> = {
  pending: 'PENDING',
  processing: 'CONFIRMED',
  shipped: 'SHIPPED',
  delivered: 'DELIVERED',
  cancelled: 'CANCELLED',
};

export interface AdminOrder {
  id: string;
  customerName: string;
  date: Date;
  total: number;
  status: OrderStatus;
  itemsCount: number;
}

export interface AdminClient {
  id: string;
  name: string;
  email: string;
  phone: string;
  joinDate: Date;
  totalOrders: number;
  totalSpent: number;
}

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './admin.html',
  styleUrl: './admin.css',
})
export class AdminComponent implements OnInit {
  activeTab = signal<AdminTab>('dashboard');
  orders = signal<AdminOrder[]>([]);
  clients = signal<AdminClient[]>([]);
  searchTerm = signal<string>('');
  selectedStatus = signal<'all' | OrderStatus>('all');
  ordersLoading = signal(false);
  ordersError = signal('');
  ordersSavingId = signal<string | null>(null);
  ordersTotal = signal(0);
  ordersPage = signal(1);
  readonly ordersPageSize = 20;
  ordersPageCount = computed(() =>
    Math.max(1, Math.ceil(this.ordersTotal() / this.ordersPageSize)),
  );

  productName = signal<string>('');
  productPrice = signal<number>(0);
  productCategory = signal<string>('Agricultura de Precisão');
  productDescription = signal<string>('');
  editingProductId = signal<string | null>(null);

  productApiLoading = signal<boolean>(false);
  productApiError = signal<string>('');
  adminProducts = signal<ProductModel[]>([]);

  storeName = signal<string>('AgroAgrega');
  storeEmail = signal<string>('contato@agroagrega.com.br');
  storePhone = signal<string>('(11) 99999-9999');
  storeCity = signal<string>('São Paulo, SP');

  showProfileModal = signal<boolean>(false);
  editStoreName = signal<string>('');
  editStoreEmail = signal<string>('');
  editStorePhone = signal<string>('');
  editStoreCity = signal<string>('');

  showPasswordModal = signal<boolean>(false);
  currentPassword = signal<string>('');
  newPassword = signal<string>('');
  confirmPassword = signal<string>('');

  filteredOrders = computed(() => {
    const term = this.searchTerm().toLowerCase();
    const orders = this.orders();

    if (!term) return orders;

    return orders.filter(
      (order) =>
        order.id.toLowerCase().includes(term) || order.customerName.toLowerCase().includes(term),
    );
  });

  filteredClients = computed(() => {
    const clients = this.clients();
    const term = this.searchTerm().toLowerCase();
    if (!term) return clients;
    return clients.filter(
      (c) => c.name.toLowerCase().includes(term) || c.email.toLowerCase().includes(term),
    );
  });

  metrics = computed(() => {
    const orders = this.orders();
    const products = this.productService.getProducts()();
    const totalOrders = orders.length;
    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
    const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const totalClients = this.clients().length;

    return {
      totalOrders: this.ordersTotal(),
      totalRevenue,
      avgOrderValue,
      totalClients,
      totalProducts: products.length,
    };
  });

  readonly statusOptions: OrderStatus[] = [
    'pending',
    'processing',
    'shipped',
    'delivered',
    'cancelled',
  ];

  constructor(
    public productService: ProductService,
    private authAdminService: AuthAdminService,
    private router: Router,
    private readonly adminOrdersApi: AdminOrdersApiService,
    private readonly auth: Auth,
  ) {}

  readonly notificationPreferences = signal({ orders: true, promotions: true });

  setNotificationPreference(key: 'orders' | 'promotions', enabled: boolean): void {
    this.notificationPreferences.update((preferences) => ({ ...preferences, [key]: enabled }));
    localStorage.setItem(
      'agroagrega-admin-notifications',
      JSON.stringify(this.notificationPreferences()),
    );
  }

  ngOnInit(): void {
    this.loadAdminOrders();
    this.clients.set(this.getMockClients());
    try {
      const preferences = JSON.parse(
        localStorage.getItem('agroagrega-admin-notifications') ?? 'null',
      );
      if (
        typeof preferences?.orders === 'boolean' &&
        typeof preferences?.promotions === 'boolean'
      ) {
        this.notificationPreferences.set(preferences);
      }
      const profile = JSON.parse(localStorage.getItem('agroagrega-admin-profile') ?? 'null');
      if (profile) {
        this.storeName.set(profile.name);
        this.storeEmail.set(profile.email);
        this.storePhone.set(profile.phone);
        this.storeCity.set(profile.city);
      }
    } catch {
      /* The initial demo data remains available. */
    }
  }

  loadAdminOrders(): void {
    this.ordersLoading.set(true);
    this.ordersError.set('');

    const selectedStatus = this.selectedStatus();
    const query = {
      page: this.ordersPage(),
      limit: this.ordersPageSize,
      ...(selectedStatus === 'all' ? {} : { status: API_STATUS_BY_UI[selectedStatus] }),
    };

    this.adminOrdersApi
      .listOrders(query)
      .pipe(finalize(() => this.ordersLoading.set(false)))
      .subscribe({
        next: (response) => {
          this.orders.set(response.items.map((order) => this.toAdminOrder(order)));
          this.ordersTotal.set(response.total);
        },
        error: (error: unknown) => {
          this.ordersError.set(this.apiErrorMessage(error));
        },
      });
  }

  private toAdminOrder(order: AdminOrderApiRecord): AdminOrder {
    const statusMap: Record<AdminOrderStatusApi, OrderStatus> = {
      PENDING: 'pending',
      CONFIRMED: 'processing',
      SHIPPED: 'shipped',
      DELIVERED: 'delivered',
      CANCELLED: 'cancelled',
    };

    return {
      id: order._id,
      customerName: order.shippingAddress?.fullName || 'Cliente',
      date: new Date(order.createdAt),
      total: order.totalCents / 100,
      status: statusMap[order.status],
      itemsCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    };
  }

  private apiErrorMessage(error: unknown): string {
    const response = error as {
      error?: { error?: { message?: string }; message?: string };
    };

    return (
      response.error?.error?.message ??
      response.error?.message ??
      'Não foi possível carregar ou atualizar os pedidos.'
    );
  }

  changeOrdersPage(offset: number): void {
    const nextPage = this.ordersPage() + offset;

    if (nextPage < 1 || nextPage > this.ordersPageCount()) return;

    this.ordersPage.set(nextPage);
    this.loadAdminOrders();
  }

  availableStatuses(order: AdminOrder): OrderStatus[] {
    const allowed: Record<OrderStatus, OrderStatus[]> = {
      pending: ['pending', 'processing', 'cancelled'],
      processing: ['processing', 'shipped', 'cancelled'],
      shipped: ['shipped', 'delivered'],
      delivered: ['delivered'],
      cancelled: ['cancelled'],
    };

    return allowed[order.status];
  }

  selectTab(tab: AdminTab): void {
    this.activeTab.set(tab);
    this.searchTerm.set('');
    this.selectedStatus.set('all');
    if (tab === 'products') {
      this.loadAdminProducts();
    }
    if (tab === 'orders' || tab === 'dashboard') {
      this.ordersPage.set(1);
      this.loadAdminOrders();
    }
  }

  private loadAdminProducts(): void {
    this.productApiLoading.set(true);
    this.productApiError.set('');
    this.productService.getCatalogApi().subscribe({
      next: (products) => {
        this.adminProducts.set(products);
        this.productApiLoading.set(false);
      },
      error: (error: unknown) => {
        this.productApiLoading.set(false);
        this.productApiError.set(
          error instanceof Error ? error.message : 'Erro ao carregar produtos.',
        );
      },
    });
  }

  onStatusFilterChange(status: 'all' | OrderStatus): void {
    this.selectedStatus.set(status);
    this.ordersPage.set(1);
    this.loadAdminOrders();
  }

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
  }

  updateOrderStatus(order: AdminOrder, newStatus: OrderStatus): void {
    if (order.status === newStatus || this.ordersSavingId()) return;

    this.ordersError.set('');
    this.ordersSavingId.set(order.id);

    this.adminOrdersApi
      .updateStatus(order.id, API_STATUS_BY_UI[newStatus])
      .pipe(finalize(() => this.ordersSavingId.set(null)))
      .subscribe({
        next: () => this.loadAdminOrders(),
        error: (error: unknown) => {
          this.ordersError.set(this.apiErrorMessage(error));
        },
      });
  }

  statusBadgeClass(status: OrderStatus): string {
    return `badge badge--${status}`;
  }

  addProduct(): void {
    if (!this.productName() || this.productPrice() <= 0) {
      alert('Nome e preço obrigatórios!');
      return;
    }
    this.productApiLoading.set(true);
    this.productApiError.set('');
    this.productService
      .createProductApi({
        title: this.productName(),
        price: this.productPrice(),
        category: this.productCategory() as ProductCategory,
        description: this.productDescription(),
        images: ['assets/images/agroagrega-icon.webp'],
        rating: 0,
        reviews: [],
      })
      .pipe(
        catchError((error: unknown) => {
          this.productApiLoading.set(false);
          this.productApiError.set(
            error instanceof Error ? error.message : 'Erro ao criar produto.',
          );
          return of(null);
        }),
      )
      .subscribe((product) => {
        this.productApiLoading.set(false);
        if (product) {
          this.clearProductForm();
          this.adminProducts.update((products) => [product, ...products]);
        }
      });
  }

  editProduct(product: ProductModel): void {
    product = this.productService.getBaseProductById(product.id) ?? product;
    this.editingProductId.set(product.id);
    this.productName.set(product.title);
    this.productPrice.set(product.price);
    this.productCategory.set(product.category);
    this.productDescription.set(product.description || '');
  }

  saveProduct(): void {
    if (!this.productName() || this.productPrice() <= 0) {
      alert('Nome e preço obrigatórios!');
      return;
    }

    const id = this.editingProductId();
    if (!id) return;

    this.productApiLoading.set(true);
    this.productApiError.set('');
    this.productService
      .updateProductApi(id, {
        title: this.productName(),
        price: this.productPrice(),
        category: this.productCategory() as ProductCategory,
        description: this.productDescription(),
      })
      .pipe(
        catchError((error: unknown) => {
          this.productApiLoading.set(false);
          this.productApiError.set(
            error instanceof Error ? error.message : 'Erro ao atualizar produto.',
          );
          return of(null);
        }),
      )
      .subscribe((product) => {
        this.productApiLoading.set(false);
        if (product) {
          this.clearProductForm();
          this.adminProducts.update((products) =>
            products.map((p) => (p.id === product.id ? product : p)),
          );
        }
      });
  }

  deleteProduct(productId: string): void {
    if (confirm('Tem certeza que deseja deletar este produto?')) {
      this.productApiLoading.set(true);
      this.productApiError.set('');
      this.productService
        .deleteProductApi(productId)
        .pipe(
          catchError((error: unknown) => {
            this.productApiLoading.set(false);
            this.productApiError.set(
              error instanceof Error ? error.message : 'Erro ao excluir produto.',
            );
            return of(null);
          }),
        )
        .subscribe((result) => {
          this.productApiLoading.set(false);
          if (result) {
            if (this.editingProductId() === productId) this.clearProductForm();
            this.adminProducts.update((products) => products.filter((p) => p.id !== productId));
          }
        });
    }
  }

  clearProductForm(): void {
    this.productName.set('');
    this.productPrice.set(0);
    this.productCategory.set('Agricultura de Precisão');
    this.productDescription.set('');
    this.editingProductId.set(null);
  }

  openProfileModal(): void {
    this.editStoreName.set(this.storeName());
    this.editStoreEmail.set(this.storeEmail());
    this.editStorePhone.set(this.storePhone());
    this.editStoreCity.set(this.storeCity());
    this.showProfileModal.set(true);
  }

  closeProfileModal(): void {
    this.showProfileModal.set(false);
  }

  saveProfile(): void {
    if (!this.editStoreName().trim() || !this.editStoreEmail().trim()) {
      alert('Nome e email são obrigatórios!');
      return;
    }
    this.storeName.set(this.editStoreName());
    this.storeEmail.set(this.editStoreEmail());
    this.storePhone.set(this.editStorePhone());
    this.storeCity.set(this.editStoreCity());
    localStorage.setItem(
      'agroagrega-admin-profile',
      JSON.stringify({
        name: this.storeName(),
        email: this.storeEmail(),
        phone: this.storePhone(),
        city: this.storeCity(),
      }),
    );
    this.showProfileModal.set(false);
    alert('✅ Perfil atualizado com sucesso!');
  }

  openPasswordModal(): void {
    this.currentPassword.set('');
    this.newPassword.set('');
    this.confirmPassword.set('');
    this.showPasswordModal.set(true);
  }

  closePasswordModal(): void {
    this.showPasswordModal.set(false);
  }

  savePassword(): void {
    const senhaAtual = this.currentPassword().trim();
    const novaSenha = this.newPassword().trim();
    const confirmacao = this.confirmPassword().trim();

    if (!senhaAtual || !novaSenha || !confirmacao) {
      alert('Preencha a senha atual, a nova senha e a confirmação.');
      return;
    }

    if (novaSenha.length < 6) {
      alert('A nova senha deve ter pelo menos 6 caracteres.');
      return;
    }

    if (novaSenha !== confirmacao) {
      alert('A confirmação da nova senha não confere.');
      return;
    }

    if (!this.authAdminService.changePassword(senhaAtual, novaSenha)) {
      alert(
        'A alteração de senha pelo painel ainda não está integrada à API. Use a recuperação de senha da conta administrativa.',
      );
      return;
    }

    this.showPasswordModal.set(false);
    alert('✅ Senha alterada com sucesso!');
  }

  clearHistory(): void {
    if (!confirm('Tem certeza que deseja limpar o histórico do painel?')) {
      return;
    }

    this.orders.set([]);
    this.clients.set([]);
    localStorage.setItem('agroagrega-admin-orders', '[]');
    alert('✅ Histórico limpo com sucesso!');
  }

  logout(): void {
    this.auth.logout();
    this.authAdminService.isLoggedIn = false;
    this.router.navigate(['/admin/login']);
  }

  private getMockOrders(): AdminOrder[] {
    return [
      {
        id: 'ORD-1001',
        customerName: 'João Pereira',
        date: new Date('2026-08-25'),
        total: 249.9,
        status: 'pending',
        itemsCount: 3,
      },
      {
        id: 'ORD-1002',
        customerName: 'Marina Souza',
        date: new Date('2026-08-27'),
        total: 89.5,
        status: 'processing',
        itemsCount: 1,
      },
      {
        id: 'ORD-1003',
        customerName: 'Carlos Lima',
        date: new Date('2026-08-28'),
        total: 512.0,
        status: 'shipped',
        itemsCount: 5,
      },
      {
        id: 'ORD-1004',
        customerName: 'Fernanda Costa',
        date: new Date('2026-08-29'),
        total: 135.75,
        status: 'delivered',
        itemsCount: 2,
      },
      {
        id: 'ORD-1005',
        customerName: 'Rafael Nunes',
        date: new Date('2026-08-30'),
        total: 320.4,
        status: 'cancelled',
        itemsCount: 4,
      },
    ];
  }

  private getMockClients(): AdminClient[] {
    return [
      {
        id: 'CLI-001',
        name: 'João Pereira',
        email: 'joao@example.com',
        phone: '(11) 98765-4321',
        joinDate: new Date('2026-06-15'),
        totalOrders: 5,
        totalSpent: 1245.5,
      },
      {
        id: 'CLI-002',
        name: 'Marina Souza',
        email: 'marina@example.com',
        phone: '(21) 99876-5432',
        joinDate: new Date('2026-07-10'),
        totalOrders: 3,
        totalSpent: 456.75,
      },
      {
        id: 'CLI-003',
        name: 'Carlos Lima',
        email: 'carlos@example.com',
        phone: '(31) 97654-3210',
        joinDate: new Date('2026-05-20'),
        totalOrders: 8,
        totalSpent: 2150.0,
      },
    ];
  }
}
