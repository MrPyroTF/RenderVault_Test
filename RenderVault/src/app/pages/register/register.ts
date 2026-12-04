import { Component, CUSTOM_ELEMENTS_SCHEMA, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { NavbarComponent } from '../../components/navbar/navbar';
import { FooterComponent } from '../../components/footer/footer';
import { EmailService } from '../../services/email';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, NavbarComponent, FooterComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './register.html',
  styleUrls: ['./register.css']
})
export class RegisterComponent implements OnDestroy {
  fullName = '';
  username = '';
  phone = '';
  email = '';
  password = '';
  userType = 'buyer';
  acceptCommissions = false;
  isSubmitting = false;

  showSuccessModal = false;
  registeredEmail = '';
  registeredUsername = '';
  registeredRole = '';
  emailSentSuccess = true;

  // Control del modal de alerta
  alertModal = {
    visible: false,
    title: '',
    message: '',
    type: 'warning' as 'warning' | 'error'
  };

  private redirectTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly apiUrl = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api/Usuario';

  constructor(
    private http: HttpClient,
    private router: Router,
    private emailService: EmailService
  ) { }

  ngOnDestroy() {
    this.clearRedirectTimer();
  }

  private clearRedirectTimer() {
    if (this.redirectTimer) {
      clearTimeout(this.redirectTimer);
      this.redirectTimer = null;
    }
  }

  openAlertModal(title: string, message: string, type: 'warning' | 'error' = 'warning') {
    this.alertModal = {
      visible: true,
      title,
      message,
      type
    };
  }

  closeAlertModal() {
    this.alertModal.visible = false;
  }

  private handleRegistrationSuccess(
    emailNormalizado: string,
    usuarioParaMostrar: string,
    tipoUsuarioTexto: string,
    emailEnviado: boolean
  ) {
    this.registeredEmail = emailNormalizado;
    this.registeredUsername = usuarioParaMostrar;
    this.registeredRole = tipoUsuarioTexto;
    this.emailSentSuccess = emailEnviado;
    this.isSubmitting = false;
    this.showSuccessModal = true;

    this.clearRedirectTimer();
    this.redirectTimer = setTimeout(() => {
      this.closeSuccessModalAndGoLogin();
    }, 3500);
  }

  onRegister() {
    if (!this.fullName.trim() || !this.email.trim() || !this.password) {
      this.openAlertModal(
        'Campos incompletos',
        'Por favor, completa los campos obligatorios.',
        'warning'
      );
      return;
    }

    if (this.isSubmitting) return;
    this.isSubmitting = true;

    const emailNormalizado = this.email.trim().toLowerCase();
    const nombreCompleto = this.fullName.trim();
    const nombreUsuario = this.username.trim();
    const usuarioParaEnvio = nombreUsuario || nombreCompleto;
    const tipoUsuarioTexto = this.userType === 'seller' ? 'Vendedor' : 'Comprador';

    this.http.get<any[]>(this.apiUrl).subscribe({
      next: (usuarios) => {
        const userExists = (usuarios || []).some(
          (u) => String(u.correo ?? u.email ?? '').toLowerCase() === emailNormalizado
        );

        if (userExists) {
          this.isSubmitting = false;
          this.openAlertModal(
            'Correo ya registrado',
            'Este correo electrónico ya está registrado.',
            'warning'
          );
          return;
        }

        const payload = {
          usuarioId: 0,
          nombreCompleto,
          nombreUsuario,
          telefono: this.phone.trim(),
          correo: emailNormalizado,
          contrasena: this.password,
          tipoUsuario: tipoUsuarioTexto,
          aceptaComisiones: this.userType === 'seller' ? this.acceptCommissions : false
        };

        this.http.post<any>(this.apiUrl, payload).subscribe({
          next: () => {
            this.emailService
              .sendRegistrationEmail({
                email: emailNormalizado,
                fullName: nombreCompleto,
                username: usuarioParaEnvio,
                userType: tipoUsuarioTexto
              })
              .then(() => {
                this.handleRegistrationSuccess(emailNormalizado, usuarioParaEnvio, tipoUsuarioTexto, true);
              })
              .catch((emailErr) => {
                console.error('Cuenta creada, pero falló el envío del correo de bienvenida:', emailErr);
                this.handleRegistrationSuccess(emailNormalizado, usuarioParaEnvio, tipoUsuarioTexto, false);
              });
          },
          error: (err) => {
            this.isSubmitting = false;
            console.error('Error al guardar usuario en la API:', err);
            this.openAlertModal(
              'Error de registro',
              'No se pudo crear la cuenta en la base de datos.',
              'error'
            );
          }
        });
      },
      error: (err) => {
        this.isSubmitting = false;
        console.error('Error al consultar usuarios existentes:', err);
        this.openAlertModal(
          'Error de conexión',
          'No se pudo conectar con el servidor para validar el registro.',
          'error'
        );
      }
    });
  }

  closeSuccessModalAndGoLogin() {
    this.clearRedirectTimer();
    this.showSuccessModal = false;
    this.router.navigate(['/login']);
  }
}
