import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ProductNavbar } from '../../components/product-navbar/product-navbar';
import { FooterComponent } from '../../components/footer/footer';
import { ProductCard } from '../../components/product-card/product-card';

export interface CatalogProduct {
  id: string;
  title: string;
  vendedorId: number | null;
  vendedorNombreUsuario: string;
  sellerDisplay: string;
  hasGlb: boolean;
  hasFbx: boolean;
  hasObj: boolean;
  price: number;
  imageUrl: string;
  modelSrc: string;
  description: string;
  visits: number;
  polygons: number;
}

@Component({
  selector: 'app-productos',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterModule,
    ProductNavbar,
    FooterComponent,
    ProductCard
  ],
  templateUrl: './productos.html',
  styleUrls: ['./productos.css']
})
export class ProductosComponent implements OnInit, OnDestroy {
  private readonly pageSize = 20;
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';
  private readonly apiUrl = `${this.apiBase}/Producto`;

  allProducts: CatalogProduct[] = [];
  isLoading = true;

  searchQuery = '';
  selectedFormatFilter: 'ALL' | 'GLB' | 'FBX' | 'OBJ' = 'ALL';
  selectedSellerFilter = 'ALL';
  currentPage = 1;

  private querySub?: Subscription;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute
  ) { }

  ngOnInit(): void {
    const initialQuery = this.route.snapshot.queryParamMap.get('q');
    if (initialQuery !== null) {
      this.searchQuery = String(initialQuery);
    }

    this.querySub = this.route.queryParams.subscribe((params) => {
      if (params['q'] !== undefined) {
        this.searchQuery = String(params['q'] || '');
        this.currentPage = 1;
        this.cdr.detectChanges();
      }
    });

    this.cargarProductos();
  }

  ngOnDestroy(): void {
    this.querySub?.unsubscribe();
  }

  @HostListener('window:navbar-search', ['$event'])
  onNavbarSearch(event: Event): void {
    const customEvent = event as CustomEvent<string>;
    this.searchQuery = String(customEvent?.detail ?? '');
    this.currentPage = 1;
    this.cdr.detectChanges();
  }

  get availableSellers(): string[] {
    const set = new Set<string>();
    for (const p of this.allProducts) {
      if (p.sellerDisplay) {
        set.add(p.sellerDisplay);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  get filteredProducts(): CatalogProduct[] {
    const query = this.searchQuery.trim().toLowerCase();

    return this.allProducts.filter((p) => {
      const matchesQuery =
        !query ||
        p.title.toLowerCase().includes(query) ||
        p.sellerDisplay.toLowerCase().includes(query) ||
        p.description.toLowerCase().includes(query) ||
        (query === 'glb' && p.hasGlb) ||
        (query === 'fbx' && p.hasFbx) ||
        (query === 'obj' && p.hasObj);

      const matchesFormat =
        this.selectedFormatFilter === 'ALL' ||
        (this.selectedFormatFilter === 'GLB' && p.hasGlb) ||
        (this.selectedFormatFilter === 'FBX' && p.hasFbx) ||
        (this.selectedFormatFilter === 'OBJ' && p.hasObj);

      const matchesSeller =
        this.selectedSellerFilter === 'ALL' ||
        p.sellerDisplay.toLowerCase() === this.selectedSellerFilter.toLowerCase();

      return matchesQuery && matchesFormat && matchesSeller;
    });
  }

  get totalPages(): number {
    const total = Math.ceil(this.filteredProducts.length / this.pageSize);
    return total > 0 ? total : 1;
  }

  get pages(): number[] {
    return Array.from({ length: this.totalPages }, (_, i) => i + 1);
  }

  get paginatedProducts(): CatalogProduct[] {
    const safePage = Math.min(Math.max(this.currentPage, 1), this.totalPages);
    const startIndex = (safePage - 1) * this.pageSize;
    return this.filteredProducts.slice(startIndex, startIndex + this.pageSize);
  }

  onFiltersChange(): void {
    this.currentPage = 1;
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.currentPage) return;
    this.currentPage = page;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  nextPage(): void {
    if (this.currentPage < this.totalPages) {
      this.goToPage(this.currentPage + 1);
    }
  }

  prevPage(): void {
    if (this.currentPage > 1) {
      this.goToPage(this.currentPage - 1);
    }
  }

  private buildSellerDisplay(vendedorId: number | null, username: string): string {
    if (!vendedorId || vendedorId <= 0) {
      return 'RenderVault_Test_Service';
    }
    const clean = username.trim();
    if (!clean || clean.toLowerCase() === 'rendervault') {
      return 'RenderVault_Test_Service';
    }
    return clean.startsWith('@') ? clean : `@${clean}`;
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

  private mapearEnlacesPorProducto(enlaces: any[]): Map<number, { glb: string; fbx: string; obj: string }> {
    const mapa = new Map<number, { glb: string; fbx: string; obj: string }>();
    for (const e of enlaces || []) {
      const pId = Number(e.productoId ?? e.ProductoId ?? 0);
      if (pId <= 0) continue;

      const actual = mapa.get(pId) ?? { glb: '', fbx: '', obj: '' };
      const glb = String(e.enlaceGlb ?? e.EnlaceGlb ?? '').trim();
      const fbx = String(e.enlaceFbx ?? e.EnlaceFbx ?? '').trim();
      const obj = String(e.enlaceObj ?? e.EnlaceObj ?? '').trim();

      mapa.set(pId, {
        glb: actual.glb || glb,
        fbx: actual.fbx || fbx,
        obj: actual.obj || obj
      });
    }
    return mapa;
  }

  cargarProductos(): void {
    this.isLoading = true;
    this.cdr.detectChanges();

    forkJoin({
      productos: this.http.get<any[]>(this.apiUrl).pipe(
        catchError((err) => {
          console.error('Error al obtener productos desde la API:', err);
          return of(null);
        })
      ),
      enlaces: this.http.get<any[]>(`${this.apiBase}/EnlaceDescarga`).pipe(
        catchError((err) => {
          console.error('Error al cargar enlaces de descarga desde /api/EnlaceDescarga:', err);
          return of([]);
        })
      )
    }).subscribe({
      next: ({ productos, enlaces }) => {
        if (productos === null) {
          this.allProducts = [];
          this.isLoading = false;
          this.cdr.detectChanges();
          return;
        }

        const mapaEnlaces = this.mapearEnlacesPorProducto(enlaces || []);

        this.allProducts = (productos || []).map((p, index) => {
          const productoIdNum = Number(p.productoId ?? p.ProductoId ?? p.id ?? 0);
          const idStr = productoIdNum > 0 ? String(productoIdNum) : String(index + 1);
          const enl = productoIdNum > 0 ? mapaEnlaces.get(productoIdNum) : undefined;

          const glb = String(enl?.glb ?? '').trim();
          const fbx = String(enl?.fbx ?? '').trim();
          const obj = String(enl?.obj ?? '').trim();
          const previewGlb = String(p.enlaceGlb ?? p.EnlaceGlb ?? '').trim();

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
            id: idStr,
            title: String(p.titulo ?? p.Titulo ?? ''),
            vendedorId,
            vendedorNombreUsuario,
            sellerDisplay: this.buildSellerDisplay(vendedorId, vendedorNombreUsuario),
            hasGlb: Boolean(glb),
            hasFbx: Boolean(fbx),
            hasObj: Boolean(obj),
            price: Number(p.precio ?? p.Precio ?? 0),
            imageUrl: '',
            modelSrc: glb || previewGlb || fbx || obj || '',
            description: String(p.descripcion ?? p.Descripcion ?? ''),
            visits: Number(p.visitas ?? p.Visitas ?? 0),
            polygons: Number(p.poligonos ?? p.Poligonos ?? 0)
          };
        });

        this.currentPage = 1;
        this.isLoading = false;
        this.cdr.detectChanges();

        this.resolverUsernames();
      }
    });
  }

  private resolverUsernames(): void {
    const necesitaConsulta = this.allProducts.some(
      (p) => p.vendedorId && !p.vendedorNombreUsuario
    );
    if (!necesitaConsulta) return;

    this.http.get<any[]>(`${this.apiBase}/Usuario`).subscribe({
      next: (usuarios) => {
        const mapaUsuarios = this.mapearUsuarios(usuarios);
        let actualizado = false;

        for (const p of this.allProducts) {
          if (p.vendedorId && !p.vendedorNombreUsuario) {
            const username = mapaUsuarios.get(p.vendedorId);
            if (username) {
              p.vendedorNombreUsuario = username;
              p.sellerDisplay = this.buildSellerDisplay(p.vendedorId, username);
              actualizado = true;
            }
          }
        }

        if (actualizado) {
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        console.error('Error al resolver usuarios desde /api/Usuario:', err);
      }
    });
  }
}
