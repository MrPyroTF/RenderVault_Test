import { Component, OnInit, OnDestroy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, NavigationEnd } from '@angular/router';
import { Subscription } from 'rxjs';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './navbar.html',
  styleUrls: ['./navbar.css']
})
export class NavbarComponent implements OnInit, OnDestroy {
  isMenuOpen = false;
  cartCount = 0;
  currentUser: any = null;
  userInitials = '';
  isDropdownOpen = false;
  isUserDropdownOpen = false;
  userRoleText = 'COMPRADOR';
  isSeller = false;

  private routerSub?: Subscription;

  constructor(private router: Router) { }

  ngOnInit() {
    this.updateCartCount();
    this.loadUserSession();

    this.routerSub = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        this.loadUserSession();
        this.updateCartCount();
      });
  }

  ngOnDestroy() {
    this.routerSub?.unsubscribe();
  }

  @HostListener('window:cart-updated')
  onCartUpdated() {
    this.updateCartCount();
  }

  @HostListener('window:session-updated')
  onSessionUpdated() {
    this.loadUserSession();
  }

  @HostListener('window:storage', ['$event'])
  onStorageChange(event: StorageEvent) {
    if (event.key === 'rendervault_cart') {
      this.updateCartCount();
    }
    if (event.key === 'rendervault_session') {
      this.loadUserSession();
    }
  }

  loadUserSession() {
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
        const cartItems = JSON.parse(savedCart);
        this.cartCount = Array.isArray(cartItems) ? cartItems.length : 0;
      } catch (e) {
        this.cartCount = 0;
      }
    } else {
      this.cartCount = 0;
    }
  }

  irAProductos() {
    this.isMenuOpen = false;
    this.isDropdownOpen = false;
    this.isUserDropdownOpen = false;
    this.router.navigate(['/productos']);
  }

  irAPublicarModelo() {
    this.isMenuOpen = false;
    this.isDropdownOpen = false;
    this.isUserDropdownOpen = false;
    this.router.navigate(['/publicar-modelo']);
  }

  toggleMenu() {
    this.isMenuOpen = !this.isMenuOpen;
  }

  toggleDropdown() {
    this.isDropdownOpen = !this.isDropdownOpen;
    this.isUserDropdownOpen = this.isDropdownOpen;
  }

  toggleUserDropdown() {
    this.isUserDropdownOpen = !this.isUserDropdownOpen;
    this.isDropdownOpen = this.isUserDropdownOpen;
  }

  logout() {
    localStorage.removeItem('rendervault_session');
    this.currentUser = null;
    this.userInitials = '';
    this.isSeller = false;
    this.userRoleText = 'COMPRADOR';
    this.isDropdownOpen = false;
    this.isUserDropdownOpen = false;
    this.router.navigate(['/login']);
  }

  @HostListener('window:session-expired')
  onSessionExpired() {
    this.currentUser = null;
    this.userInitials = '';
    this.isSeller = false;
    this.userRoleText = 'COMPRADOR';
    this.isDropdownOpen = false;
    this.isUserDropdownOpen = false;
  }
}
