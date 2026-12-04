import { Component, OnInit, OnDestroy, signal, inject, ChangeDetectorRef } from '@angular/core';
import { RouterOutlet, Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { LoadingModal } from './components/loading-modal/loading-modal';
import { LoadingService } from './services/loading';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, LoadingModal],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App implements OnInit, OnDestroy {
  protected readonly title = signal('rendervault');

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly loadingService = inject(LoadingService);
  private readonly cdr = inject(ChangeDetectorRef);

  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';
  private readonly productsCacheKey = 'rendervault_products_cache';

  protected readonly isBootstrapping = signal(true);
  protected readonly bootstrapStatus = signal('Sincronizando catálogo y modelos 3D...');

  protected sessionExpiredModal = false;

  private inactivityTime = 0;
  private checkInterval: any = null;
  private hasActivity = false;
  private boundHandleActivity: any;

  async ngOnInit() {
    this.setupInactivityTracker();
    await this.preloadGlobalCatalogAndModels();
  }

  ngOnDestroy() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }
    if (this.boundHandleActivity) {
      window.removeEventListener('mousemove', this.boundHandleActivity);
      window.removeEventListener('keydown', this.boundHandleActivity);
      window.removeEventListener('click', this.boundHandleActivity);
      window.removeEventListener('scroll', this.boundHandleActivity);
      window.removeEventListener('touchstart', this.boundHandleActivity);
    }
  }

  private async preloadGlobalCatalogAndModels(): Promise<void> {
    this.isBootstrapping.set(true);
    this.bootstrapStatus.set('Cargando publicaciones y modelos 3D...');
    this.loadingService.show();

    // Timeout de seguridad (8s) para garantizar que la PWA nunca se quede trabada
    const timeoutGuard = new Promise<void>((resolve) => {
      setTimeout(() => resolve(), 8000);
    });

    const preloadTask = async () => {
      try {
        const productos = await firstValueFrom(this.http.get<any[]>(`${this.apiBase}/Producto`));
        const lista = Array.isArray(productos) ? productos : [];

        localStorage.setItem(this.productsCacheKey, JSON.stringify(lista));

        // Extrae los enlaces de modelos 3D disponibles en las publicaciones
        const modelUrls = Array.from(
          new Set(
            lista
              .map((p) =>
                String(
                  p?.enlaceGlb ??
                  p?.EnlaceGlb ??
                  p?.modeloUrl ??
                  p?.ModeloUrl ??
                  ''
                ).trim()
              )
              .filter((url) => !!url)
          )
        );

        if (modelUrls.length > 0) {
          this.bootstrapStatus.set(`Descargando ${modelUrls.length} modelos 3D...`);
          await this.prefetchModels(modelUrls);
        }
      } catch (err) {
        console.warn('Precarga inicial con respaldo en caché local:', err);
      }
    };

    await Promise.race([preloadTask(), timeoutGuard]);

    this.loadingService.hide();
    this.isBootstrapping.set(false);
    this.cdr.detectChanges();
  }

  private async prefetchModels(urls: string[]): Promise<void> {
    if (typeof fetch === 'undefined') return;

    const tasks = urls.map(async (url) => {
      try {
        await fetch(url, { mode: 'cors', cache: 'default' });
      } catch {
        // En caso de que un modelo externo bloquea CORS o falla, no bloquea el arranque de la PWA
      }
    });

    await Promise.allSettled(tasks);
  }

  private setupInactivityTracker() {
    this.boundHandleActivity = () => this.registerActivity();

    window.addEventListener('mousemove', this.boundHandleActivity);
    window.addEventListener('keydown', this.boundHandleActivity);
    window.addEventListener('click', this.boundHandleActivity);
    window.addEventListener('scroll', this.boundHandleActivity);
    window.addEventListener('touchstart', this.boundHandleActivity);

    this.checkInterval = setInterval(() => {
      this.evaluateInactivity();
    }, 60000);
  }

  private registerActivity() {
    this.hasActivity = true;
  }

  private evaluateInactivity() {
    const session = localStorage.getItem('rendervault_session');
    if (!session) {
      this.inactivityTime = 0;
      return;
    }

    if (this.hasActivity) {
      this.inactivityTime = 0;
      this.hasActivity = false;
    } else {
      this.inactivityTime++;

      if (this.inactivityTime >= 10) {
        this.logoutDueToInactivity();
      }
    }
  }

  private logoutDueToInactivity() {
    localStorage.removeItem('rendervault_session');
    this.inactivityTime = 0;
    this.sessionExpiredModal = true;
    this.cdr.detectChanges();
  }

  protected closeSessionExpiredModal() {
    this.sessionExpiredModal = false;
    this.router.navigate(['/login']);
  }
}
