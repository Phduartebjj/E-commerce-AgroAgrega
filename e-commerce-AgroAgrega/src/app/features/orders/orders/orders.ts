import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { OrderService } from '@core/services/order/order.service';

import { OrderComponent } from './order/order';

@Component({
  selector: 'app-orders',
  imports: [OrderComponent, RouterLink],
  templateUrl: './orders.html',
  styleUrl: './orders.css',
})
export class Orders {
  private readonly orderService = inject(OrderService);

  protected readonly orders = this.orderService.getOrders();
}
