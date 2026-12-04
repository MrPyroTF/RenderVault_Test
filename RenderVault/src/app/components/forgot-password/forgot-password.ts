import { Component, OnInit, CUSTOM_ELEMENTS_SCHEMA, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { NavbarComponent } from '../../components/navbar/navbar';
import { FooterComponent } from '../../components/footer/footer';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, NavbarComponent, FooterComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './forgot-password.html',
  styleUrls: ['./forgot-password.css']
})
export class ForgotPasswordComponent implements OnInit {
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';

  token = '';
  newPassword = '';
  confirmPassword = '';
  errorMessage = '';

  isLoadingModalOpen = false;
  isSuccessView = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.route.queryParams.subscribe((params) => {
      this.token = (params['token'] || '').trim();
    });
  }

  async onSubmitNewPassword() {
    this.errorMessage = '';
    this.isSuccessView = false;

    if (!this.newPassword || this.newPassword.length < 6) {
      this.errorMessage = 'La contraseña debe tener al menos 6 caracteres.';
      return;
    }

    if (this.newPassword !== this.confirmPassword) {
      this.errorMessage = 'Las contraseñas no coinciden.';
      return;
    }

    const pendingResets = JSON.parse(localStorage.getItem('rendervault_reset_tokens') || '{}');
    const resetEntry = this.token ? pendingResets[this.token] : null;

    if (!resetEntry) {
      this.errorMessage = 'El enlace de recuperación es inválido o ya expiró.';
      return;
    }

    this.isLoadingModalOpen = true;
    this.cdr.detectChanges();

    try {
      const targetEmail = String(resetEntry.email || '').trim().toLowerCase();

      const resp: any = await firstValueFrom(
        this.http.post(`${this.apiBase}/Usuario/cambiar-password`, {
          correo: targetEmail,
          nuevaContrasena: this.newPassword
        })
      );

      if (!resp || resp.exito !== true) {
        this.isLoadingModalOpen = false;
        this.errorMessage =
          resp?.mensaje || 'No se pudo actualizar la contraseña en la base de datos.';
        this.cdr.detectChanges();
        return;
      }

      delete pendingResets[this.token];
      localStorage.setItem('rendervault_reset_tokens', JSON.stringify(pendingResets));

      this.isLoadingModalOpen = false;
      this.isSuccessView = true;
      this.cdr.detectChanges();
    } catch (err: any) {
      console.error('Error al actualizar contraseña:', err);
      this.isLoadingModalOpen = false;
      this.errorMessage =
        err?.error?.mensaje ||
        err?.error?.message ||
        `Error ${err?.status || ''} al actualizar la contraseña en la base de datos.`.trim();
      this.cdr.detectChanges();
    }
  }

  goToLogin() {
    this.router.navigate(['/login']);
  }
}