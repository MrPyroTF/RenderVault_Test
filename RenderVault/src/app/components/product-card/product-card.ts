import { Component, Input, Output, EventEmitter, OnInit, CUSTOM_ELEMENTS_SCHEMA, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';

@Component({
  selector: 'app-product-card',
  standalone: true,
  imports: [CommonModule, RouterModule],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './product-card.html',
  styleUrls: ['./product-card.css']
})
export class ProductCard implements OnInit {
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';

  @Input() product: any;
  @Output() onAddToCart = new EventEmitter<void>();

  resolvedSellerUsername: string = '';

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const p = this.product;
    if (!p) return;

    const directo = String(
      p.vendedorNombreUsuario ??
      p.VendedorNombreUsuario ??
      p.nombreUsuarioVendedor ??
      p.NombreUsuarioVendedor ??
      p.vendedorNombre ??
      p.nombreVendedor ??
      p.sellerUsername ??
      p.sellerName ??
      p.username ??
      p.nombreUsuario ??
      ''
    ).trim();

    if (directo) {
      this.resolvedSellerUsername = directo;
      return;
    }

    const vendedorId = Number(p.vendedorId ?? p.VendedorId ?? p.usuarioId ?? p.UsuarioId ?? 0);
    if (!vendedorId) return;

    this.http.get<any[]>(`${this.apiBase}/Usuario`).subscribe({
      next: (usuarios) => {
        const encontrado = (usuarios || []).find(
          (u) => Number(u.usuarioId ?? u.UsuarioId ?? u.id ?? 0) === vendedorId
        );
        const username = String(
          encontrado?.nombreUsuario ?? encontrado?.NombreUsuario ?? encontrado?.username ?? ''
        ).trim();

        if (username) {
          this.resolvedSellerUsername = username;
          this.cdr.detectChanges();
        }
      },
      error: () => {}
    });
  }

  get sellerDisplay(): string {
    const rawUsername = this.resolvedSellerUsername.trim();

    if (!rawUsername || rawUsername.toLowerCase() === 'rendervault') {
      return 'RenderVault_Test_Service';
    }

    return rawUsername.startsWith('@') ? rawUsername : `@${rawUsername}`;
  }

  addToCart(event: Event) {
    event.stopPropagation();
    this.onAddToCart.emit();
  }
}