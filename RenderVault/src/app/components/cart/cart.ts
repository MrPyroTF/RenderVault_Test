import {
  Component,
  OnInit,
  OnDestroy,
  CUSTOM_ELEMENTS_SCHEMA,
  ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { NavbarComponent } from '../../components/navbar/navbar';
import { FooterComponent } from '../../components/footer/footer';
import emailjs from '@emailjs/browser';

// Referencia global a Stripe.js cargada en la aplicación
declare const Stripe: any;

// Estructura de cada modelo 3D dentro del carrito
interface CartItem {
  id: string;
  productId: string;
  title: string;
  price: number;
  fileType: string;
  quantity: number;
  modelSrc?: string;
  enlaceGlb?: string;
  enlaceFbx?: string;
  enlaceObj?: string;
}

@Component({
  selector: 'app-cart',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NavbarComponent, FooterComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './cart.html',
  styleUrls: ['./cart.css']
})
export class CartComponent implements OnInit, OnDestroy {
  // URL base de la API y clave pública de Stripe en modo prueba
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';
  private readonly stripePublicKey = 'pk_test_51UfUldAY7veZPsRzOs5B69gRDv4gmli0YFaOwlpxnTMjfDCwco3I2nL7CNVPcDyCIUlBOq6n7B6Pep53Hy92wsGN00HRI92v2a';

  // Estado del carrito y diccionario de productos sincronizados desde la API
  cartItems: CartItem[] = [];
  apiProductsMap: { [key: string]: any } = {};

  // Estado del modal de pago con Stripe
  showStripeModal = false;
  cardholderName = '';
  stripeErrorMessage = '';
  isProcessingCheckout = false;

  // Instancia y campos montados de Stripe Elements
  private stripeInstance: any = null;
  private stripeCardNumber: any = null;
  private stripeCardExpiry: any = null;
  private stripeCardCvc: any = null;

  // Datos del modal de compra exitosa
  showSuccessModal = false;
  completedOrderId = '';
  completedOrderEmail = '';

  // Estado del modal de alertas y redirección a login
  alertModal = {
    visible: false,
    title: '',
    message: '',
    type: 'warning' as 'warning' | 'error',
    redirectLogin: false
  };

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) { }

  // Carga el carrito local y sincroniza el catálogo desde la API al iniciar
  ngOnInit() {
    this.loadCart();
    this.loadProductsFromApi();
  }

  // Limpia los elementos de Stripe al destruir el componente
  ngOnDestroy() {
    this.destroyStripeElement();
  }

  // Lee y parsea los ítems guardados en localStorage
  loadCart() {
    const savedCart = localStorage.getItem('rendervault_cart');
    if (savedCart) {
      try {
        this.cartItems = JSON.parse(savedCart);
      } catch {
        this.cartItems = [];
      }
    }
  }

  // Consulta los productos en la API para mapearlos por ID
  private loadProductsFromApi() {
    this.http.get<any[]>(`${this.apiBase}/Producto`).subscribe({
      next: (productos) => {
        (productos || []).forEach((p) => {
          const id = String(p.productoId ?? p.ProductoId ?? p.id ?? '');
          if (id) {
            this.apiProductsMap[id] = p;
          }
        });
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al sincronizar productos con la base de datos:', err);
      }
    });
  }

  // Persiste el carrito y notifica a otros componentes que hubo cambios
  saveCart() {
    localStorage.setItem('rendervault_cart', JSON.stringify(this.cartItems));
    window.dispatchEvent(new Event('cart-updated'));
  }

  // Resuelve la URL del modelo priorizando el enlace de la API según formato disponible
  getModelUrl(item: CartItem): string {
    const prodApi = this.apiProductsMap[String(item.productId)];
    const glbApi = prodApi?.enlaceGlb ?? prodApi?.EnlaceGlb ?? '';
    const fbxApi = prodApi?.enlaceFbx ?? prodApi?.EnlaceFbx ?? '';
    const objApi = prodApi?.enlaceObj ?? prodApi?.EnlaceObj ?? '';

    return (
      glbApi ||
      item.enlaceGlb ||
      item.modelSrc ||
      fbxApi ||
      objApi ||
      ''
    );
  }

  // Cálculos de subtotal, IVA (16%) y total del carrito
  get subtotal(): number {
    return this.cartItems.reduce((acc, item) => acc + item.price * (item.quantity || 1), 0);
  }

  get iva(): number {
    return this.subtotal * 0.16;
  }

  get total(): number {
    return this.subtotal + this.iva;
  }

  get totalItems(): number {
    return this.cartItems.length;
  }

  // Elimina un producto del carrito y actualiza el almacenamiento
  removeItem(id: string) {
    this.cartItems = this.cartItems.filter((item) => item.id !== id);
    this.saveCart();
  }

  // Obtiene los datos del usuario autenticado desde la sesión local
  private getLoggedUser(): any | null {
    const sessionRaw = localStorage.getItem('rendervault_session');
    if (!sessionRaw) return null;
    try {
      const parsed = JSON.parse(sessionRaw);
      return parsed?.user && typeof parsed.user === 'object' ? parsed.user : parsed;
    } catch {
      return null;
    }
  }

  // Muestra un modal de advertencia o error
  openAlertModal(title: string, message: string, type: 'warning' | 'error' = 'warning', redirectLogin = false) {
    this.alertModal = {
      visible: true,
      title,
      message,
      type,
      redirectLogin
    };
    this.cdr.detectChanges();
  }

  // Cierra el modal de alerta y redirige a login si aplica
  closeAlertModal() {
    const shouldRedirect = this.alertModal.redirectLogin;
    this.alertModal.visible = false;
    if (shouldRedirect) {
      this.router.navigate(['/login']);
    }
  }

  // Valida sesión, prepara los datos del titular y abre el modal de pago con Stripe
  openStripePaymentModal() {
    if (this.cartItems.length === 0 || this.isProcessingCheckout) {
      return;
    }

    const sessionUser = this.getLoggedUser();
    const userEmail = (sessionUser?.email || sessionUser?.correo || '').trim();

    if (!userEmail || !userEmail.includes('@')) {
      this.openAlertModal(
        'Inicia sesión para continuar',
        'Debes iniciar sesión con una cuenta válida para completar tu compra en RenderVault.',
        'warning',
        true
      );
      return;
    }

    this.cardholderName =
      sessionUser?.nombreCompleto ||
      sessionUser?.fullName ||
      sessionUser?.nombreUsuario ||
      '';
    this.stripeErrorMessage = '';
    this.showStripeModal = true;
    this.cdr.detectChanges();

    setTimeout(() => this.mountStripeCardElement(), 50);
  }

  // Cierra el modal de Stripe y desmonta los inputs de tarjeta
  closeStripeModal() {
    if (this.isProcessingCheckout) return;
    this.showStripeModal = false;
    this.stripeErrorMessage = '';
    this.destroyStripeElement();
  }

  // Inicializa Stripe y monta los campos de número, expiración y CVC
  private mountStripeCardElement() {
    if (typeof Stripe === 'undefined') {
      this.stripeErrorMessage = 'No se pudo cargar Stripe.js. Verifica tu conexión a internet.';
      this.cdr.detectChanges();
      return;
    }

    this.destroyStripeElement();

    try {
      this.stripeInstance = Stripe(this.stripePublicKey);
      const elements = this.stripeInstance.elements();

      const style = {
        base: {
          color: '#f1f5f9',
          fontFamily: '"Segoe UI", Roboto, sans-serif',
          fontSmoothing: 'antialiased',
          fontSize: '15px',
          '::placeholder': {
            color: '#64748b'
          }
        },
        invalid: {
          color: '#f87171',
          iconColor: '#f87171'
        }
      };

      this.stripeCardNumber = elements.create('cardNumber', { style });
      this.stripeCardExpiry = elements.create('cardExpiry', { style });
      this.stripeCardCvc = elements.create('cardCvc', { style });

      this.stripeCardNumber.mount('#stripe-card-number');
      this.stripeCardExpiry.mount('#stripe-card-expiry');
      this.stripeCardCvc.mount('#stripe-card-cvc');

      const handleChange = (event: any) => {
        this.stripeErrorMessage = event.error ? event.error.message : '';
        this.cdr.detectChanges();
      };

      this.stripeCardNumber.on('change', handleChange);
      this.stripeCardExpiry.on('change', handleChange);
      this.stripeCardCvc.on('change', handleChange);
    } catch (err) {
      console.error('Error al inicializar Stripe Elements:', err);
      this.stripeErrorMessage = 'No se pudo inicializar el formulario de tarjeta.';
      this.cdr.detectChanges();
    }
  }

  // Desmonta y destruye cada elemento de Stripe
  private destroyStripeElement() {
    [this.stripeCardNumber, this.stripeCardExpiry, this.stripeCardCvc].forEach((el) => {
      if (el) {
        try {
          el.unmount();
          el.destroy();
        } catch { }
      }
    });
    this.stripeCardNumber = null;
    this.stripeCardExpiry = null;
    this.stripeCardCvc = null;
  }

  // Cierra el modal de confirmación de compra
  closeSuccessModal() {
    this.showSuccessModal = false;
  }

  // Navega hacia la vista de compras del usuario
  goToMyPurchases() {
    this.showSuccessModal = false;
    this.router.navigate(['/mis-compras']);
  }

  // Procesa el pago con Stripe, registra en la base de datos y envía el correo de resumen
  async confirmStripePayment() {
    if (this.cartItems.length === 0 || this.isProcessingCheckout) {
      return;
    }

    if (!this.cardholderName.trim()) {
      this.stripeErrorMessage = 'Ingresa el nombre del titular de la tarjeta.';
      return;
    }

    if (!this.stripeInstance || !this.stripeCardNumber || !this.stripeCardExpiry || !this.stripeCardCvc) {
      this.stripeErrorMessage = 'El módulo de Stripe no está listo. Intenta cerrar y abrir nuevamente.';
      return;
    }

    const sessionUser = this.getLoggedUser();
    const userEmail = (sessionUser?.email || sessionUser?.correo || '').trim();
    const usuarioId = Number(sessionUser?.usuarioId ?? sessionUser?.UsuarioId ?? sessionUser?.id ?? 0);

    if (!userEmail || !userEmail.includes('@')) {
      this.closeStripeModal();
      this.openAlertModal(
        'Sesión no válida',
        'Tu sesión expiró o no es válida. Inicia sesión nuevamente para continuar.',
        'warning',
        true
      );
      return;
    }

    this.isProcessingCheckout = true;
    this.stripeErrorMessage = '';

    try {
      const orderId = 'RV-' + Math.floor(100000 + Math.random() * 900000);
      const itemsSummary = this.cartItems
        .map((item) => `${item.title} (${item.fileType}) x${item.quantity || 1} - $${item.price.toFixed(2)}`)
        .join(' | ');

      const { paymentMethod, error: pmError } = await this.stripeInstance.createPaymentMethod({
        type: 'card',
        card: this.stripeCardNumber,
        billing_details: {
          name: this.cardholderName.trim(),
          email: userEmail
        }
      });

      if (pmError) {
        this.stripeErrorMessage = pmError.message || 'No se pudo validar la tarjeta.';
        this.isProcessingCheckout = false;
        this.cdr.detectChanges();
        return;
      }

      let stripeTransactionId = paymentMethod.id;

      try {
        const intentRes: any = await firstValueFrom(
          this.http.post(`${this.apiBase}/Stripe/create-payment-intent`, {
            amount: Math.round(this.total * 100),
            currency: 'mxn',
            paymentMethodId: paymentMethod.id,
            email: userEmail,
            metadata: {
              order_id: orderId,
              usuario_id: String(usuarioId || ''),
              items: itemsSummary.slice(0, 500),
              total_mxn: this.total.toFixed(2),
              moneda: 'MXN'
            }
          })
        );

        if (intentRes?.id || intentRes?.paymentIntentId) {
          stripeTransactionId = intentRes.id || intentRes.paymentIntentId;
        } else if (intentRes?.clientSecret) {
          const { paymentIntent, error: confirmError } = await this.stripeInstance.confirmCardPayment(
            intentRes.clientSecret,
            { payment_method: paymentMethod.id }
          );

          if (confirmError) {
            this.stripeErrorMessage = confirmError.message || 'El pago fue rechazado por el banco.';
            this.isProcessingCheckout = false;
            this.cdr.detectChanges();
            return;
          }

          if (paymentIntent?.id) {
            stripeTransactionId = paymentIntent.id;
          }
        }
      } catch {
        // Conserva paymentMethod.id si el endpoint no existe o no responde
      }

      await this.registerPurchaseInDatabase(usuarioId, stripeTransactionId);

      const summaryParams = {
        email: userEmail,
        order_id: orderId,
        orders: this.cartItems.map((item) => ({
          name: item.title,
          units: item.fileType,
          price: item.price.toFixed(2)
        })),
        cost: {
          subtotal: this.subtotal.toFixed(2),
          iva: this.iva.toFixed(2),
          total: this.total.toFixed(2)
        }
      };

      const SERVICE_ID = 'service_xj4fn7q';
      const PUBLIC_KEY = 'lxcAsElzwVw3ve67E';
      const TEMPLATE_SUMMARY_ID = 'template_vjf6evd';

      await emailjs.send(SERVICE_ID, TEMPLATE_SUMMARY_ID, summaryParams, PUBLIC_KEY);

      this.completedOrderId = orderId;
      this.completedOrderEmail = userEmail;
      this.cartItems = [];
      this.saveCart();

      this.showStripeModal = false;
      this.destroyStripeElement();
      this.showSuccessModal = true;
      this.cdr.detectChanges();
    } catch (err) {
      console.error('Error al procesar el pago:', err);
      this.showStripeModal = false;
      this.destroyStripeElement();
      this.openAlertModal(
        'Error al procesar la compra',
        'El pago no pudo completarse o hubo un problema al generar tu recibo. Intenta nuevamente.',
        'error'
      );
    } finally {
      this.isProcessingCheckout = false;
      this.cdr.detectChanges();
    }
  }

  // Registra cada ítem en /Compra y su formato/enlace en /DetalleCompra
  private async registerPurchaseInDatabase(usuarioId: number, stripeTransactionId: string): Promise<void> {
    if (!usuarioId || this.cartItems.length === 0) return;

    try {
      for (const item of this.cartItems) {
        const productoId = Number(item.productId) || null;
        const unitSubtotal = Number((item.price * (item.quantity || 1)).toFixed(2));
        const unitIva = Number((unitSubtotal * 0.16).toFixed(2));
        const unitTotal = Number((unitSubtotal + unitIva).toFixed(2));

        const compraPayload = {
          compraId: 0,
          usuarioId,
          productoId,
          comisionId: null,
          fechaCompra: new Date().toISOString(),
          subtotal: unitSubtotal,
          iva: unitIva,
          total: unitTotal,
          metodoPago: 'Stripe',
          referenciaPago: stripeTransactionId
        };

        const compraCreada: any = await firstValueFrom(
          this.http.post(`${this.apiBase}/Compra`, compraPayload)
        );

        const compraId = Number(compraCreada?.compraId ?? compraCreada?.CompraId ?? compraCreada?.id ?? 0);

        if (compraId && productoId) {
          const prodApi = this.apiProductsMap[String(item.productId)];
          const format = String(item.fileType || '').toLowerCase();
          let enlaceDescarga = '';

          if (format === 'fbx') {
            enlaceDescarga = prodApi?.enlaceFbx || prodApi?.EnlaceFbx || item.enlaceFbx || '';
          } else if (format === 'glb') {
            enlaceDescarga = prodApi?.enlaceGlb || prodApi?.EnlaceGlb || item.enlaceGlb || '';
          } else if (format === 'obj') {
            enlaceDescarga = prodApi?.enlaceObj || prodApi?.EnlaceObj || item.enlaceObj || '';
          }

          await firstValueFrom(
            this.http.post(`${this.apiBase}/DetalleCompra`, {
              detalleCompraId: 0,
              compraId,
              productoId,
              formato: String(item.fileType || 'GLB').toUpperCase(),
              precioUnitario: Number(item.price.toFixed(2)),
              enlaceDescarga
            })
          ).catch(() => { });
        }
      }
    } catch (dbErr) {
      console.error('No se pudo registrar la compra en /api/Compra:', dbErr);
    }
  }
}
