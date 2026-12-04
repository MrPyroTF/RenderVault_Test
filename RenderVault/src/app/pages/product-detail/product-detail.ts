import { Component, OnInit, CUSTOM_ELEMENTS_SCHEMA, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { ProductNavbar } from '../../components/product-navbar/product-navbar';
import { FooterComponent } from '../../components/footer/footer';

export type FormatoArchivo3D = 'GLB' | 'FBX' | 'OBJ';

export interface FileTypeOption {
  value: 'glb' | 'fbx' | 'obj';
  label: string;
}

@Component({
  selector: 'app-product-detail',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, ProductNavbar, FooterComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './product-detail.html',
  styleUrls: ['./product-detail.css']
})
export class ProductDetail implements OnInit {
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';

  product: any = null;
  currentProductId: string | null = null;
  availableFileTypes: FileTypeOption[] = [];
  selectedFileType: 'glb' | 'fbx' | 'obj' = 'glb';

  reviews: any[] = [];
  selectedRating: number = 0;
  hoverRating: number = 0;
  newComment: string = '';
  isSubmittingReview: boolean = false;

  reviewModal = {
    visible: false,
    title: '',
    message: '',
    type: 'success' as 'success' | 'warning' | 'error'
  };

  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.route.paramMap.subscribe((params) => {
      this.currentProductId = params.get('id');
      if (this.currentProductId) {
        const idNum = Number(this.currentProductId);
        this.cargarProducto(idNum);
        this.loadReviews(idNum);
      }
    });
  }

  openReviewModal(title: string, message: string, type: 'success' | 'warning' | 'error' = 'success'): void {
    this.reviewModal = { visible: true, title, message, type };
    this.cdr.detectChanges();
  }

  closeReviewModal(): void {
    this.reviewModal.visible = false;
    this.cdr.detectChanges();
  }

  private getAvailableFileTypesFromLinks(glb: string, fbx: string, obj: string): FileTypeOption[] {
    const options: FileTypeOption[] = [];
    if (glb.trim()) options.push({ value: 'glb', label: 'glTF / GLB (.glb)' });
    if (fbx.trim()) options.push({ value: 'fbx', label: 'FBX (.fbx)' });
    if (obj.trim()) options.push({ value: 'obj', label: 'OBJ (.obj)' });
    return options;
  }

  private aplicarFormatosDisponibles(glb: string, fbx: string, obj: string): void {
    const formats = this.getAvailableFileTypesFromLinks(glb, fbx, obj);
    this.availableFileTypes = formats;

    if (formats.length > 0) {
      if (!formats.some((f) => f.value === this.selectedFileType)) {
        this.selectedFileType = formats[0].value;
      }
    }

    if (this.product) {
      this.product.enlaceGlb = glb;
      this.product.enlaceFbx = fbx;
      this.product.enlaceObj = obj;
    }
  }

  private cargarEnlacesDescarga(id: number): void {
    this.http.get<any[]>(`${this.apiBase}/EnlaceDescarga`).subscribe({
      next: (enlaces) => {
        const registro = (enlaces || []).find(
          (e) => Number(e.productoId ?? e.ProductoId ?? 0) === id
        );

        const glb = String(registro?.enlaceGlb ?? registro?.EnlaceGlb ?? '').trim();
        const fbx = String(registro?.enlaceFbx ?? registro?.EnlaceFbx ?? '').trim();
        const obj = String(registro?.enlaceObj ?? registro?.EnlaceObj ?? '').trim();

        this.aplicarFormatosDisponibles(glb, fbx, obj);
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar enlaces de descarga desde /api/EnlaceDescarga:', err);
        this.aplicarFormatosDisponibles('', '', '');
        this.cdr.detectChanges();
      }
    });
  }

  private resolverSellerUsername(data: any): void {
    const directo = String(
      data.vendedorNombreUsuario ??
      data.VendedorNombreUsuario ??
      data.nombreUsuarioVendedor ??
      data.NombreUsuarioVendedor ??
      data.nombreUsuario ??
      data.NombreUsuario ??
      ''
    ).trim();

    if (directo) {
      if (this.product) {
        this.product.sellerUsername = directo;
        this.cdr.detectChanges();
      }
      return;
    }

    const vendedorId = Number(data.vendedorId ?? data.VendedorId ?? 0);
    if (!vendedorId) return;

    this.http.get<any[]>(`${this.apiBase}/Usuario`).subscribe({
      next: (usuarios) => {
        const usuario = (usuarios || []).find(
          (u) => Number(u.usuarioId ?? u.UsuarioId ?? u.id ?? 0) === vendedorId
        );
        const username = String(
          usuario?.nombreUsuario ?? usuario?.NombreUsuario ?? usuario?.username ?? ''
        ).trim();

        if (username && this.product) {
          this.product.sellerUsername = username;
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        console.error('Error al consultar vendedor en /api/Usuario:', err);
      }
    });
  }

  private cargarProducto(id: number): void {
    this.availableFileTypes = [];

    this.http.get<any>(`${this.apiBase}/Producto/${id}`).subscribe({
      next: (res) => {
        const data = Array.isArray(res) ? res[0] : res;
        if (!data) {
          this.product = null;
          this.availableFileTypes = [];
          this.cdr.detectChanges();
          return;
        }

        const previewGlb = String(data.enlaceGlb ?? data.EnlaceGlb ?? '').trim();
        const titulo = String(data.titulo ?? data.Titulo ?? '');

        this.product = {
          ...data,
          id: data.productoId ?? data.ProductoId ?? data.id ?? id,
          title: titulo,
          price: Number(data.precio ?? data.Precio ?? 0),
          description: String(data.descripcion ?? data.Descripcion ?? ''),
          sellerUsername: String(
            data.vendedorNombreUsuario ??
            data.VendedorNombreUsuario ??
            data.nombreUsuario ??
            data.NombreUsuario ??
            ''
          ).trim(),
          enlaceGlb: '',
          enlaceFbx: '',
          enlaceObj: '',
          modelSrc: previewGlb,
          alt: titulo
        };

        this.resolverSellerUsername(data);
        this.cargarEnlacesDescarga(id);
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar producto desde la API:', err);
        this.product = null;
        this.availableFileTypes = [];
        this.cdr.detectChanges();
      }
    });
  }

  onFileChange(event: any) {
    this.selectedFileType = event.target.value;
  }

  loadReviews(productId?: number) {
    const idNum = productId ?? Number(this.currentProductId);
    if (!idNum) return;

    this.http.get<any[]>(`${this.apiBase}/Review`).subscribe({
      next: (allReviews) => {
        const filtradas = (allReviews || []).filter(
          (r) => Number(r.productoId ?? r.ProductoId) === idNum
        );

        this.reviews = filtradas.map((r) => ({
          reviewId: r.reviewId ?? r.ReviewId ?? r.id,
          productoId: Number(r.productoId ?? r.ProductoId ?? idNum),
          usuarioId: Number(r.usuarioId ?? r.UsuarioId ?? 0),
          userName: r.nombreUsuario ?? r.NombreUsuario ?? '',
          rating: Number(r.calificacion ?? r.Calificacion ?? 5),
          comment: r.comentario ?? r.Comentario ?? '',
          date: r.fechaResena ?? r.FechaResena ?? ''
        }));

        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar reseñas desde la API:', err);
        this.reviews = [];
        this.cdr.detectChanges();
      }
    });
  }

  setRating(rating: number) {
    this.selectedRating = rating;
  }

  setHoverRating(rating: number) {
    this.hoverRating = rating;
  }

  clearHoverRating() {
    this.hoverRating = 0;
  }

  submitReview() {
    if (this.isSubmittingReview) return;

    if (this.selectedRating === 0) {
      this.openReviewModal('Calificación requerida', 'Selecciona al menos una estrella.', 'warning');
      return;
    }

    if (!this.currentProductId) return;

    const rawSession = localStorage.getItem('rendervault_session');
    if (!rawSession) {
      this.openReviewModal('Sesión requerida', 'Debes iniciar sesión para publicar una reseña.', 'warning');
      return;
    }

    let usuarioId = 0;
    let nombreUsuario = '';
    try {
      const parsed = JSON.parse(rawSession);
      const sesion = parsed?.user && typeof parsed.user === 'object' ? parsed.user : parsed;
      usuarioId = Number(sesion?.usuarioId ?? sesion?.UsuarioId ?? sesion?.id ?? 0);
      nombreUsuario = String(sesion?.nombreUsuario ?? sesion?.NombreUsuario ?? sesion?.username ?? '').trim();
    } catch {
      usuarioId = 0;
    }

    if (!usuarioId) {
      this.openReviewModal('Sesión no válida', 'No se pudo identificar tu usuario en la sesión.', 'warning');
      return;
    }

    const ahoraIso = new Date().toISOString();
    const payload = {
      productoId: Number(this.currentProductId),
      ProductoId: Number(this.currentProductId),
      usuarioId,
      UsuarioId: usuarioId,
      nombreUsuario,
      NombreUsuario: nombreUsuario,
      calificacion: this.selectedRating,
      Calificacion: this.selectedRating,
      comentario: this.newComment.trim(),
      Comentario: this.newComment.trim(),
      fechaResena: ahoraIso,
      FechaResena: ahoraIso
    };

    this.isSubmittingReview = true;
    this.cdr.detectChanges();

    this.http.post<any>(`${this.apiBase}/Review`, payload).subscribe({
      next: () => {
        this.isSubmittingReview = false;
        this.selectedRating = 0;
        this.hoverRating = 0;
        this.newComment = '';
        this.loadReviews(Number(this.currentProductId));
        this.openReviewModal('¡Reseña publicada!', 'Tu reseña se guardó correctamente.', 'success');
      },
      error: (err) => {
        console.error('Error al guardar reseña en la API:', err);
        this.isSubmittingReview = false;
        const detalle =
          typeof err?.error === 'string'
            ? err.error
            : err?.error?.mensaje || err?.error?.title || 'No fue posible enviar la reseña.';
        this.openReviewModal('Error al enviar reseña', detalle, 'error');
      }
    });
  }

  private appendSelectedProductToCart(): boolean {
    if (!this.product || !this.currentProductId || !this.selectedFileType) return false;

    const uniqueCartId = `${this.currentProductId}-${this.selectedFileType}`;
    const productToAdd = {
      id: uniqueCartId,
      productId: this.currentProductId,
      title: this.product.title,
      price: this.product.price,
      fileType: this.selectedFileType.toUpperCase(),
      quantity: 1,
      modelSrc: this.product.modelSrc,
      enlaceGlb: this.product.enlaceGlb ?? '',
      enlaceFbx: this.product.enlaceFbx ?? '',
      enlaceObj: this.product.enlaceObj ?? ''
    };

    const savedCart = localStorage.getItem('rendervault_cart');
    const cartItems: any[] = savedCart ? JSON.parse(savedCart) : [];

    if (!cartItems.some((item) => item.id === productToAdd.id)) {
      cartItems.push(productToAdd);
      localStorage.setItem('rendervault_cart', JSON.stringify(cartItems));
      window.dispatchEvent(new Event('cart-updated'));
      return true;
    }

    return false;
  }

  addToCart() {
    this.appendSelectedProductToCart();
  }

  buyNow() {
    this.appendSelectedProductToCart();
    this.router.navigate(['/carrito']);
  }
}