import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { NavbarComponent } from '../../components/navbar/navbar';
import { FooterComponent } from '../../components/footer/footer';
import { ProductCard } from '../../components/product-card/product-card';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    NavbarComponent,
    FooterComponent,
    ProductCard
  ],
  templateUrl: './home.html',
  styleUrls: ['./home.css']
})
export class Home implements OnInit {
  private readonly maxVisibleProducts = 10;
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';
  private readonly apiUrl = `${this.apiBase}/Producto`;

  featuredProducts: any[] = [];
  isLoading = true;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.cargarProductos();
  }

  private shuffleAndLimit<T>(items: T[], limit: number): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, limit);
  }

  private mapearUsuarios(usuarios: any[]): Map<number, string> {
    const mapa = new Map<number, string>();
    for (const u of usuarios || []) {
      const id = Number(u.usuarioId ?? u.UsuarioId ?? u.id ?? 0);
      const username = String(
        u.nombreUsuario ?? u.NombreUsuario ?? u.username ?? ''
      ).trim();
      if (id > 0 && username) {
        mapa.set(id, username);
      }
    }
    return mapa;
  }

  cargarProductos(): void {
    this.isLoading = true;
    this.cdr.detectChanges();

    this.http.get<any[]>(this.apiUrl).subscribe({
      next: (data) => {
        const mapped = (data || []).map((p, index) => {
          const glb = p.enlaceGlb ?? p.EnlaceGlb ?? '';
          const fbx = p.enlaceFbx ?? p.EnlaceFbx ?? '';
          const obj = p.enlaceObj ?? p.EnlaceObj ?? '';

          const rawVendorId = p.vendedorId ?? p.VendedorId ?? null;
          const vendorIdNum = Number(rawVendorId);
          const vendedorId =
            rawVendorId !== null &&
              rawVendorId !== undefined &&
              String(rawVendorId).trim() !== '' &&
              !Number.isNaN(vendorIdNum) &&
              vendorIdNum > 0
              ? vendorIdNum
              : null;

          const vendedorNombreUsuario = String(
            p.vendedorNombreUsuario ??
            p.VendedorNombreUsuario ??
            p.nombreUsuario ??
            p.NombreUsuario ??
            ''
          ).trim();

          return {
            id: String(p.productoId ?? p.ProductoId ?? index + 1),
            title: p.titulo ?? p.Titulo ?? '',
            vendedorId,
            vendedorNombreUsuario,
            price: Number(p.precio ?? p.Precio ?? 0),
            imageUrl: '',
            modelSrc: glb || fbx || obj || '',
            description: p.descripcion ?? p.Descripcion ?? '',
            visits: p.visitas ?? p.Visitas ?? 0,
            polygons: p.poligonos ?? p.Poligonos ?? 0
          };
        });

        this.featuredProducts = this.shuffleAndLimit(mapped, this.maxVisibleProducts);
        this.isLoading = false;
        this.cdr.detectChanges();

        this.resolverUsernamesVisibles();
      },
      error: (err) => {
        console.error('Error al obtener productos desde la API:', err);
        this.featuredProducts = [];
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private resolverUsernamesVisibles(): void {
    const necesitaConsulta = this.featuredProducts.some(
      (item) => item.vendedorId && !item.vendedorNombreUsuario
    );
    if (!necesitaConsulta) return;

    this.http.get<any[]>(`${this.apiBase}/Usuario`).subscribe({
      next: (usuarios) => {
        const mapaUsuarios = this.mapearUsuarios(usuarios);
        let actualizado = false;

        for (const item of this.featuredProducts) {
          if (item.vendedorId && !item.vendedorNombreUsuario) {
            const encontrado = mapaUsuarios.get(item.vendedorId);
            if (encontrado) {
              item.vendedorNombreUsuario = encontrado;
              actualizado = true;
            }
          }
        }

        if (actualizado) {
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        console.error('Error al resolver nombres de usuario desde /api/Usuario:', err);
      }
    });
  }

  addToCart(product: any) {
    const defaultFileType = 'FBX';
    const uniqueCartId = `${product.id}-${defaultFileType.toLowerCase()}`;

    const productToAdd = {
      id: uniqueCartId,
      productId: product.id,
      title: product.title,
      price: product.price,
      fileType: defaultFileType,
      quantity: 1
    };

    const savedCart = localStorage.getItem('rendervault_cart');
    let cartItems: any[] = savedCart ? JSON.parse(savedCart) : [];

    const existingIndex = cartItems.findIndex(item => item.id === productToAdd.id);

    if (existingIndex === -1) {
      cartItems.push(productToAdd);
      localStorage.setItem('rendervault_cart', JSON.stringify(cartItems));
      window.dispatchEvent(new Event('cart-updated'));
    }
  }
}
