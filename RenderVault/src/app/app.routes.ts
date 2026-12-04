import { Routes } from '@angular/router';
import { Home } from './pages/home/home';
import { AboutUs } from './pages/about-us/about-us';
import { ProductDetail } from './pages/product-detail/product-detail';
import { CartComponent } from './components/cart/cart';
import { LoginComponent } from './pages/login/login';
import { RegisterComponent } from './pages/register/register';
import { ForgotPasswordComponent } from './components/forgot-password/forgot-password';
import { MyPurchasesComponent } from './components/my-purchases/my-purchases';
import { PublicarModeloComponent } from './pages/publicar-modelo/publicar-modelo';
import { ProductosComponent } from './pages/productos/productos';

export const routes: Routes = [
  { path: '', component: Home },
  { path: 'productos', component: ProductosComponent },
  { path: 'about-us', component: AboutUs },
  { path: 'product/:id', component: ProductDetail },
  { path: 'carrito', component: CartComponent },
  { path: 'login', component: LoginComponent },
  { path: 'register', component: RegisterComponent },
  { path: 'forgot-password', component: ForgotPasswordComponent },
  { path: 'mis-compras', component: MyPurchasesComponent },
  { path: 'publicar-modelo', component: PublicarModeloComponent },
  { path: '**', redirectTo: '' }
];
