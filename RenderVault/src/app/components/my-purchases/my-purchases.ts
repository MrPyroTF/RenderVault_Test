import { Component, OnInit, CUSTOM_ELEMENTS_SCHEMA, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { NavbarComponent } from '../navbar/navbar';
import { FooterComponent } from '../footer/footer';

export interface PurchasedModel {
  purchaseId: string;
  orderId: string;
  productId: string;
  title: string;
  price: number;
  fileType: string;
  purchaseDate: string;
  category: 'general' | 'commission';
  downloadUrl: string;
  modelSrc: string;
}

@Component({
  selector: 'app-my-purchases',
  standalone: true,
  imports: [CommonModule, RouterModule, NavbarComponent, FooterComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './my-purchases.html',
  styleUrls: ['./my-purchases.css']
})
export class MyPurchasesComponent implements OnInit {
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';

  generalPurchases: PurchasedModel[] = [];
  commissionPurchases: PurchasedModel[] = [];
  isLoading = true;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) { }

  ngOnInit(): void {
    this.loadPurchases();
  }

  private extraerLista(res: any): any[] {
    if (Array.isArray(res)) return res;
    if (res && typeof res === 'object') {
      if (Array.isArray(res.data)) return res.data;
      if (Array.isArray(res.value)) return res.value;
      if (Array.isArray(res.items)) return res.items;
      if (Array.isArray(res.compras)) return res.compras;
      if (Array.isArray(res.detalles)) return res.detalles;
    }
    return [];
  }

  private obtenerIdDeObjeto(obj: any): number {
    if (!obj || typeof obj !== 'object') return 0;
    const candidatos = [
      obj.usuarioId,
      obj.UsuarioId,
      obj.idUsuario,
      obj.IdUsuario,
      obj.userId,
      obj.UserId,
      obj.id,
      obj.Id
    ];
    for (const val of candidatos) {
      const num = Number(val);
      if (!Number.isNaN(num) && num > 0) return num;
    }
    return 0;
  }

  private leerSesionLocal(): { usuarioId: number; correo: string; nombreUsuario: string } {
    const keys = ['rendervault_session', 'rendervault_usuario', 'usuario', 'user'];

    for (const key of keys) {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (!raw) continue;

      try {
        const parsed = JSON.parse(raw);
        const candidatosObj = [
          parsed,
          parsed?.user,
          parsed?.usuario,
          parsed?.data,
          parsed?.data?.user,
          parsed?.data?.usuario
        ];

        let usuarioId = 0;
        for (const obj of candidatosObj) {
          usuarioId = this.obtenerIdDeObjeto(obj);
          if (usuarioId > 0) break;
        }

        const base =
          (parsed?.user && typeof parsed.user === 'object' && parsed.user) ||
          (parsed?.usuario && typeof parsed.usuario === 'object' && parsed.usuario) ||
          (parsed?.data && typeof parsed.data === 'object' && parsed.data) ||
          parsed;

        const correo = String(
          base?.correo ?? base?.Correo ?? base?.email ?? base?.Email ?? parsed?.correo ?? ''
        )
          .trim()
          .toLowerCase();

        const nombreUsuario = String(
          base?.nombreUsuario ??
          base?.NombreUsuario ??
          base?.username ??
          base?.Username ??
          parsed?.nombreUsuario ??
          ''
        )
          .trim()
          .toLowerCase();

        if (usuarioId > 0 || correo || nombreUsuario) {
          return { usuarioId, correo, nombreUsuario };
        }
      } catch {
        const numeric = Number(raw);
        if (!Number.isNaN(numeric) && numeric > 0) {
          return { usuarioId: numeric, correo: '', nombreUsuario: '' };
        }
      }
    }

    const fallbackId = Number(
      localStorage.getItem('usuarioId') ??
      localStorage.getItem('UsuarioId') ??
      sessionStorage.getItem('usuarioId') ??
      0
    );
    return { usuarioId: fallbackId > 0 ? fallbackId : 0, correo: '', nombreUsuario: '' };
  }

  private obtenerUsuarioIdCompra(c: any): number {
    return this.obtenerIdDeObjeto(c);
  }

  private normalizarFormato(raw: any): 'GLB' | 'FBX' | 'OBJ' | '' {
    const limpio = String(raw ?? '').trim().toUpperCase();
    if (limpio === 'GLB' || limpio === 'FBX' || limpio === 'OBJ') {
      return limpio;
    }
    return '';
  }

  private resolverUrlPorFormato(
    formato: 'GLB' | 'FBX' | 'OBJ',
    detalle: any,
    enl: any,
    prod: any
  ): string {
    const enlaceDetalle = String(
      detalle?.enlaceDescarga ?? detalle?.EnlaceDescarga ?? ''
    ).trim();
    if (enlaceDetalle) return enlaceDetalle;

    const glb = String(enl?.enlaceGlb ?? enl?.EnlaceGlb ?? prod?.enlaceGlb ?? prod?.EnlaceGlb ?? '').trim();
    const fbx = String(enl?.enlaceFbx ?? enl?.EnlaceFbx ?? prod?.enlaceFbx ?? prod?.EnlaceFbx ?? '').trim();
    const obj = String(enl?.enlaceObj ?? enl?.EnlaceObj ?? prod?.enlaceObj ?? prod?.EnlaceObj ?? '').trim();

    if (formato === 'FBX') return fbx || glb || obj || '';
    if (formato === 'OBJ') return obj || glb || fbx || '';
    return glb || fbx || obj || '';
  }

  loadPurchases(): void {
    const sesion = this.leerSesionLocal();
    this.isLoading = true;

    forkJoin({
      compras: this.http.get<any>(`${this.apiBase}/Compra`).pipe(catchError(() => of([]))),
      detalles: this.http.get<any>(`${this.apiBase}/DetalleCompra`).pipe(catchError(() => of([]))),
      productos: this.http.get<any>(`${this.apiBase}/Producto`).pipe(catchError(() => of([]))),
      comisiones: this.http.get<any>(`${this.apiBase}/Comision`).pipe(catchError(() => of([]))),
      enlaces: this.http.get<any>(`${this.apiBase}/EnlaceDescarga`).pipe(catchError(() => of([]))),
      usuarios: this.http.get<any>(`${this.apiBase}/Usuario`).pipe(catchError(() => of([])))
    }).subscribe({
      next: ({ compras, detalles, productos, comisiones, enlaces, usuarios }) => {
        const listaCompras = this.extraerLista(compras);
        const listaDetalles = this.extraerLista(detalles);
        const listaProductos = this.extraerLista(productos);
        const listaComisiones = this.extraerLista(comisiones);
        const listaEnlaces = this.extraerLista(enlaces);
        const listaUsuarios = this.extraerLista(usuarios);

        let usuarioId = sesion.usuarioId;

        if (usuarioId <= 0 && (sesion.correo || sesion.nombreUsuario)) {
          const encontrado = listaUsuarios.find((u) => {
            const c = String(u.correo ?? u.Correo ?? '').trim().toLowerCase();
            const n = String(u.nombreUsuario ?? u.NombreUsuario ?? '').trim().toLowerCase();
            return (sesion.correo && c === sesion.correo) || (sesion.nombreUsuario && n === sesion.nombreUsuario);
          });
          usuarioId = this.obtenerIdDeObjeto(encontrado);
        }

        if (usuarioId <= 0) {
          this.generalPurchases = [];
          this.commissionPurchases = [];
          this.isLoading = false;
          this.cdr.detectChanges();
          return;
        }

        const comprasUsuario = listaCompras.filter(
          (c) => this.obtenerUsuarioIdCompra(c) === usuarioId
        );

        const productosMap: Record<number, any> = {};
        listaProductos.forEach((p) => {
          const pId = Number(p.productoId ?? p.ProductoId ?? p.id ?? 0);
          if (pId > 0) productosMap[pId] = p;
        });

        const comisionesMap: Record<number, any> = {};
        listaComisiones.forEach((cm) => {
          const cmId = Number(cm.comisionId ?? cm.ComisionId ?? cm.id ?? 0);
          if (cmId > 0) comisionesMap[cmId] = cm;
        });

        const enlacesPorProducto: Record<number, any> = {};
        listaEnlaces.forEach((e) => {
          const pId = Number(e.productoId ?? e.ProductoId ?? 0);
          if (pId > 0) enlacesPorProducto[pId] = e;
        });

        // Agrupa detalles de compra por compraId
        const detallesPorCompra: Record<number, any[]> = {};
        listaDetalles.forEach((d) => {
          const cId = Number(d.compraId ?? d.CompraId ?? 0);
          if (cId > 0) {
            if (!detallesPorCompra[cId]) detallesPorCompra[cId] = [];
            detallesPorCompra[cId].push(d);
          }
        });

        // Cuenta cuántas compras del mismo producto se hicieron en la misma referencia o fecha
        const conteoPorProductoGrupo: Record<string, number> = {};
        const indicePorProductoGrupo: Record<string, number> = {};

        for (const c of comprasUsuario) {
          const productoId = Number(c.productoId ?? c.ProductoId ?? 0);
          if (productoId > 0) {
            const ref = String(c.referenciaPago ?? c.ReferenciaPago ?? c.fechaCompra ?? c.FechaCompra ?? '').trim();
            const claveGrupo = `${productoId}::${ref}`;
            conteoPorProductoGrupo[claveGrupo] = (conteoPorProductoGrupo[claveGrupo] || 0) + 1;
          }
        }

        const generalList: PurchasedModel[] = [];
        const commissionList: PurchasedModel[] = [];
        const comisionesAgregadas = new Set<number>();

        comprasUsuario.forEach((c) => {
          const compraId = Number(c.compraId ?? c.CompraId ?? c.id ?? 0);
          const productoId = Number(c.productoId ?? c.ProductoId ?? 0);
          const comisionId = Number(c.comisionId ?? c.ComisionId ?? 0);

          const rawDate = c.fechaCompra ?? c.FechaCompra ?? '';
          const purchaseDate = rawDate
            ? new Date(rawDate).toLocaleDateString('es-MX', {
              year: 'numeric',
              month: 'short',
              day: 'numeric'
            })
            : 'Reciente';

          if (productoId > 0) {
            const prod = productosMap[productoId] || {};
            const enl = enlacesPorProducto[productoId] || {};

            const fbx = String(enl.enlaceFbx ?? enl.EnlaceFbx ?? prod.enlaceFbx ?? prod.EnlaceFbx ?? '').trim();
            const glb = String(enl.enlaceGlb ?? enl.EnlaceGlb ?? prod.enlaceGlb ?? prod.EnlaceGlb ?? '').trim();
            const obj = String(enl.enlaceObj ?? enl.EnlaceObj ?? prod.enlaceObj ?? prod.EnlaceObj ?? '').trim();
            const previewGlb = String(prod.enlaceGlb ?? prod.EnlaceGlb ?? '').trim();

            const formatosDisponibles: ('GLB' | 'FBX' | 'OBJ')[] = [];
            if (glb) formatosDisponibles.push('GLB');
            if (fbx) formatosDisponibles.push('FBX');
            if (obj) formatosDisponibles.push('OBJ');

            const ref = String(c.referenciaPago ?? c.ReferenciaPago ?? c.fechaCompra ?? c.FechaCompra ?? '').trim();
            const claveGrupo = `${productoId}::${ref}`;
            const idxEnGrupo = indicePorProductoGrupo[claveGrupo] || 0;
            indicePorProductoGrupo[claveGrupo] = idxEnGrupo + 1;

            const detallesDeCompra = (detallesPorCompra[compraId] || []).filter((d) => {
              const dProdId = Number(d.productoId ?? d.ProductoId ?? 0);
              return !dProdId || dProdId === productoId;
            });

            if (detallesDeCompra.length > 0) {
              detallesDeCompra.forEach((det, idx) => {
                const formatoGuardado = this.normalizarFormato(det.formato ?? det.Formato);
                const fileType: 'GLB' | 'FBX' | 'OBJ' =
                  formatoGuardado ||
                  formatosDisponibles[idxEnGrupo % (formatosDisponibles.length || 1)] ||
                  'GLB';

                const downloadUrl = this.resolverUrlPorFormato(fileType, det, enl, prod);

                generalList.push({
                  purchaseId: `${compraId}-${idx}`,
                  orderId: `RV-${compraId}`,
                  productId: String(productoId),
                  title: prod.titulo ?? prod.Titulo ?? `Modelo #${productoId}`,
                  price: Number(det.precioUnitario ?? det.PrecioUnitario ?? prod.precio ?? prod.Precio ?? 0),
                  fileType,
                  purchaseDate,
                  category: 'general',
                  downloadUrl,
                  modelSrc: previewGlb || glb || 'models/ShockWaveFOCBoneless.glb'
                });
              });
            } else {
              const formatoCompra = this.normalizarFormato(c.formato ?? c.Formato);
              const totalEnGrupo = conteoPorProductoGrupo[claveGrupo] || 1;

              const fileType: 'GLB' | 'FBX' | 'OBJ' =
                formatoCompra ||
                (totalEnGrupo > 1 && formatosDisponibles.length > 0
                  ? formatosDisponibles[idxEnGrupo % formatosDisponibles.length]
                  : glb
                    ? 'GLB'
                    : fbx
                      ? 'FBX'
                      : obj
                        ? 'OBJ'
                        : 'GLB');

              const downloadUrl = this.resolverUrlPorFormato(fileType, null, enl, prod);

              generalList.push({
                purchaseId: String(compraId),
                orderId: `RV-${compraId}`,
                productId: String(productoId),
                title: prod.titulo ?? prod.Titulo ?? `Modelo #${productoId}`,
                price: Number(prod.precio ?? prod.Precio ?? 0),
                fileType,
                purchaseDate,
                category: 'general',
                downloadUrl,
                modelSrc: previewGlb || glb || 'models/ShockWaveFOCBoneless.glb'
              });
            }
          }

          if (comisionId > 0) {
            comisionesAgregadas.add(comisionId);
            const com = comisionesMap[comisionId] || {};
            const linkDescarga = String(com.linkDescarga ?? com.LinkDescarga ?? '').trim();
            const linkPreview = String(com.linkGitHubPreview ?? com.LinkGitHubPreview ?? '').trim();
            const rawTipo = String(com.tipoArchivo ?? com.TipoArchivo ?? 'MODELO').trim().toUpperCase();

            commissionList.push({
              purchaseId: `${compraId}-C${comisionId}`,
              orderId: `RV-${compraId}`,
              productId: String(comisionId),
              title: com.nombre ?? com.Nombre ?? `Comisión #${comisionId}`,
              price: Number(com.total ?? com.Total ?? 0),
              fileType: rawTipo || 'MODELO',
              purchaseDate,
              category: 'commission',
              downloadUrl: linkDescarga,
              modelSrc: linkPreview || linkDescarga || 'models/ShockWaveFOCBoneless.glb'
            });
          }
        });

        listaComisiones.forEach((com) => {
          const comId = Number(com.comisionId ?? com.ComisionId ?? com.id ?? 0);
          const compradorId = Number(com.compradorId ?? com.CompradorId ?? 0);
          const pagado = Boolean(com.pagado ?? com.Pagado);

          if (comId > 0 && compradorId === usuarioId && pagado && !comisionesAgregadas.has(comId)) {
            const linkDescarga = String(com.linkDescarga ?? com.LinkDescarga ?? '').trim();
            const linkPreview = String(com.linkGitHubPreview ?? com.LinkGitHubPreview ?? '').trim();
            const rawTipo = String(com.tipoArchivo ?? com.TipoArchivo ?? 'MODELO').trim().toUpperCase();

            commissionList.push({
              purchaseId: `COM-${comId}`,
              orderId: `CM-${comId}`,
              productId: String(comId),
              title: com.nombre ?? com.Nombre ?? `Comisión #${comId}`,
              price: Number(com.total ?? com.Total ?? 0),
              fileType: rawTipo || 'MODELO',
              purchaseDate: 'Pagada',
              category: 'commission',
              downloadUrl: linkDescarga,
              modelSrc: linkPreview || linkDescarga || 'models/ShockWaveFOCBoneless.glb'
            });
          }
        });

        this.generalPurchases = generalList;
        this.commissionPurchases = commissionList;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Error al cargar historial de compras desde la BD:', err);
        this.generalPurchases = [];
        this.commissionPurchases = [];
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  downloadModel(item: PurchasedModel): void {
    if (!item.downloadUrl) {
      alert('El enlace de descarga para este archivo no está disponible.');
      return;
    }

    let directUrl = item.downloadUrl;
    const driveMatch = item.downloadUrl.match(/\/file\/d\/([^/]+)\//);
    if (driveMatch && driveMatch[1]) {
      directUrl = `https://drive.google.com/uc?export=download&id=${driveMatch[1]}`;
    }

    const link = document.createElement('a');
    link.href = directUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
