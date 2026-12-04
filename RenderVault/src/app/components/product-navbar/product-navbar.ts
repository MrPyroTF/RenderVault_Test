import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Router, NavigationEnd, ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-product-navbar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './product-navbar.html',
  styleUrls: ['./product-navbar.css']
})
export class ProductNavbar implements OnInit, OnDestroy {
  isMenuOpen = false;
  cartItemCount = 0;
  searchQuery = '';

  currentUser: any = null;
  userInitials = '';
  isUserDropdownOpen = false;

  userRoleText = 'COMPRADOR';
  isSeller = false;

  private routerSub?: Subscription;
  private querySub?: Subscription;

  constructor(
    private router: Router,
    private route: ActivatedRoute
  ) { }

  ngOnInit() {
    this.updateCartCount();
    this.checkUserSession();

    this.querySub = this.route.queryParams.subscribe((params) => {
      if (params['q'] !== undefined) {
        this.searchQuery = String(params['q'] || '');
      }
    });

    this.routerSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.checkUserSession();
        this.updateCartCount();
      });
  }

  ngOnDestroy() {
    this.routerSub?.unsubscribe();
    this.querySub?.unsubscribe();
  }

  onSearchSubmit() {
    const trimmed = this.searchQuery.trim();
    this.isMenuOpen = false;
    this.isUserDropdownOpen = false;

    window.dispatchEvent(new CustomEvent('navbar-search', { detail: trimmed }));

    this.router.navigate(['/productos'], {
      queryParams: trimmed ? { q: trimmed } : {}
    });
  }

  clearSearch() {
    this.searchQuery = '';
    window.dispatchEvent(new CustomEvent('navbar-search', { detail: '' }));

    if (this.router.url.startsWith('/productos')) {
      this.router.navigate(['/productos'], { queryParams: {} });
    }
  }

  @HostListener('window:cart-updated')
  onCartUpdated() {
    this.updateCartCount();
  }

  @HostListener('window:session-updated')
  onSessionUpdated() {
    this.checkUserSession();
  }

  @HostListener('window:storage', ['$event'])
  onStorageChange(event: StorageEvent) {
    if (event.key === 'rendervault_session' || event.key === 'rendervault_cart') {
      this.checkUserSession();
      this.updateCartCount();
    }
  }

  checkUserSession() {
    const session = localStorage.getItem('rendervault_session');
    if (session) {
      try {
        const parsed = JSON.parse(session);
        this.currentUser = parsed?.user && typeof parsed.user === 'object' ? parsed.user : parsed;

        const nameToUse =
          this.currentUser?.nombreUsuario ||
          this.currentUser?.username ||
          this.currentUser?.nombreCompleto ||
          this.currentUser?.fullName ||
          this.currentUser?.correo ||
          this.currentUser?.email ||
          'U';
        this.userInitials = String(nameToUse).charAt(0).toUpperCase();

        const rawRole = String(
          this.currentUser?.tipoUsuario ??
          this.currentUser?.userType ??
          this.currentUser?.role ??
          this.currentUser?.tipo ??
          'comprador'
        ).trim().toLowerCase();

        if (rawRole === 'seller' || rawRole === 'vendedor') {
          this.isSeller = true;
          this.userRoleText = 'VENDEDOR';
        } else {
          this.isSeller = false;
          this.userRoleText = 'COMPRADOR';
        }
      } catch (e) {
        this.currentUser = null;
        this.userInitials = '';
        this.isSeller = false;
        this.userRoleText = 'COMPRADOR';
      }
    } else {
      this.currentUser = null;
      this.userInitials = '';
      this.isSeller = false;
      this.userRoleText = 'COMPRADOR';
    }
  }

  updateCartCount() {
    const savedCart = localStorage.getItem('rendervault_cart');
    if (savedCart) {
      try {
        const cartItems: any[] = JSON.parse(savedCart);
        this.cartItemCount = Array.isArray(cartItems)
          ? cartItems.reduce((acc, item) => acc + (item.quantity || 1), 0)
          : 0;
      } catch (e) {
        this.cartItemCount = 0;
      }
    } else {
      this.cartItemCount = 0;
    }
  }

  irAProductos() {
    this.isMenuOpen = false;
    this.isUserDropdownOpen = false;
    this.router.navigate(['/productos']);
  }

  irAPublicarModelo() {
    this.isMenuOpen = false;
    this.isUserDropdownOpen = false;
    this.router.navigate(['/publicar-modelo']);
  }

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
  }

  toggleUserDropdown() {
    this.isUserDropdownOpen = !this.isUserDropdownOpen;
  }

  logout() {
    localStorage.removeItem('rendervault_session');
    this.currentUser = null;
    this.isSeller = false;
    this.userRoleText = 'COMPRADOR';
    this.isUserDropdownOpen = false;
    this.router.navigate(['/login']);
  }

  @HostListener('window:session-expired')
  onSessionExpired() {
    this.currentUser = null;
    this.isSeller = false;
    this.userRoleText = 'COMPRADOR';
    this.isUserDropdownOpen = false;
    this.userInitials = '';
  }
}
