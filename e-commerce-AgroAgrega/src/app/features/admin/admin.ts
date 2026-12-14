import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, of } from 'rxjs';
import { ProductService } from '@core/services/product/product.service';
import { OrderService } from '@core/services/order/order.service';
import { ProductCategory, ProductModel } from '@models/product';
import { OrderStatus as StoreOrderStatus } from '@models/order';
import { AuthAdminService } from '@core/services/auth/auth-admin.service';

export type AdminTab = 'dashboard' | 'products' | 'orders' | 'clients' | 'settings';
export type OrderStatus = 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';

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
    const orders = this.orders();
    const status = this.selectedStatus();
    const term = this.searchTerm().toLowerCase();

    let filtered = orders;
    if (status !== 'all') {
      filtered = filtered.filter(o => o.status === status);
    }
    if (term) {
      filtered = filtered.filter(o => 
        o.id.toLowerCase().includes(term) || 
        o.customerName.toLowerCase().includes(term)
      );
    }
    return filtered.sort((a, b) => b.date.getTime() - a.date.getTime());
  });

  filteredClients = computed(() => {
    const clients = this.clients();
    const term = this.searchTerm().toLowerCase();
    if (!term) return clients;
    return clients.filter(c => 
      c.name.toLowerCase().includes(term) || 
      c.email.toLowerCase().includes(term)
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
      totalOrders,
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
    private orderService: OrderService,
  ) {}

  readonly notificationPreferences = signal({ orders: true, promotions: true });

  setNotificationPreference(key: 'orders' | 'promotions', enabled: boolean): void {
    this.notificationPreferences.update((preferences) => ({ ...preferences, [key]: enabled }));
    localStorage.setItem('agroagrega-admin-notifications', JSON.stringify(this.notificationPreferences()));
  }

  ngOnInit(): void {
    this.syncOrdersFromService();
    this.clients.set(this.getMockClients());
    try {
      const preferences = JSON.parse(localStorage.getItem('agroagrega-admin-notifications') ?? 'null');
      if (typeof preferences?.orders === 'boolean' && typeof preferences?.promotions === 'boolean') {
        this.notificationPreferences.set(preferences);
      }
      const profile = JSON.parse(localStorage.getItem('agroagrega-admin-profile') ?? 'null');
      if (profile) {
        this.storeName.set(profile.name); this.storeEmail.set(profile.email);
        this.storePhone.set(profile.phone); this.storeCity.set(profile.city);
      }
      const saved = JSON.parse(localStorage.getItem('agroagrega-admin-orders') ?? 'null');
      if (Array.isArray(saved) && !this.orderService.getOrders()().length) {
        this.orders.set(saved.map((order) => ({ ...order, date: new Date(order.date) })));
      }
    } catch { /* The initial demo data remains available. */ }
  }

  private syncOrdersFromService(): void {
    const serviceOrders = this.orderService.getOrders()();

    if (!serviceOrders.length) {
      this.orders.set(this.getMockOrders());
      return;
    }

    this.orders.set(
      serviceOrders.map((order) => ({
        id: order.id,
        customerName: order.customerName || `Cliente ${order.userId.slice(0, 8)}`,
        date: new Date(order.createdAt),
        total: order.total,
        status: this.mapOrderStatus(order.status),
        itemsCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
      }))
    );
  }

  private mapOrderStatus(status: string): OrderStatus {
    const map: Record<string, OrderStatus> = {
      Pendente: 'pending',
      Confirmado: 'processing',
      'À caminho': 'shipped',
      Entregue: 'delivered',
      Cancelado: 'cancelled',
    };

    return map[status] ?? 'pending';
  }

  selectTab(tab: AdminTab): void {
    this.activeTab.set(tab);
    this.searchTerm.set('');
    this.selectedStatus.set('all');
    if (tab === 'products') {
      this.loadAdminProducts();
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
  }

  onSearchChange(term: string): void {
    this.searchTerm.set(term);
  }

  updateOrderStatus(order: AdminOrder, newStatus: OrderStatus): void {
    this.orders.update((orders) => orders.map((entry) => entry.id === order.id ? { ...entry, status: newStatus } : entry));
    const statuses = { pending: StoreOrderStatus.Pending, processing: StoreOrderStatus.Confirmed,
      shipped: StoreOrderStatus.Shipped, delivered: StoreOrderStatus.Delivered, cancelled: StoreOrderStatus.Cancelled };
    this.orderService.updateOrderStatus(order.id, statuses[newStatus]);
    localStorage.setItem('agroagrega-admin-orders', JSON.stringify(this.orders()));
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
            this.adminProducts.update((products) =>
              products.filter((p) => p.id !== productId),
            );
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
    localStorage.setItem('agroagrega-admin-profile', JSON.stringify({ name: this.storeName(), email: this.storeEmail(), phone: this.storePhone(), city: this.storeCity() }));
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
      alert('Senha atual incorreta. Entre novamente como administrador e tente outra vez.');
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
        totalSpent: 1245.50,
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
        totalSpent: 2150.00,
      },
    ];
  }
}
