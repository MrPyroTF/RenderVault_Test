import { Component, CUSTOM_ELEMENTS_SCHEMA, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ProductNavbar } from '../../components/product-navbar/product-navbar';
import { FooterComponent } from '../../components/footer/footer';

export type FormatoArchivo3D = 'GLB' | 'FBX' | 'OBJ';

@Component({
  selector: 'app-publicar-modelo',
  standalone: true,
  imports: [CommonModule, FormsModule, ProductNavbar, FooterComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './publicar-modelo.html',
  styleUrl: './publicar-modelo.css',
})
export class PublicarModeloComponent implements OnInit {
  private readonly apiBase = 'https://rendervault-api-d6gxb8cnewbkdghx.westus3-01.azurewebsites.net/api';

  readonly formatosOpciones: FormatoArchivo3D[] = ['GLB', 'FBX', 'OBJ'];

  nombreModelo = '';
  precio: number | null = null;
  urlPreviewGlb = '';
  descripcion = '';

  vendedorUsername = '';
  vendedorEmail = '';
  vendedorId: number | null = null;

  formatosSeleccionados: Record<FormatoArchivo3D, boolean> = {
    GLB: false,
    FBX: false,
    OBJ: false,
  };

  enlacesDescarga: Record<FormatoArchivo3D, string> = {
    GLB: '',
    FBX: '',
    OBJ: '',
  };

  modalErrorMensaje: string | null = null;
  mostrarModalTerminos = false;
  terminosAceptados = false;
  mensajeExito: string | null = null;
  enviando = false;

  constructor(
    private http: HttpClient,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.cargarSesionActiva();
  }

  private cargarSesionActiva(): void {
    const sessionRaw = localStorage.getItem('rendervault_session');
    if (!sessionRaw) {
      this.vendedorUsername = '';
      this.vendedorEmail = '';
      this.vendedorId = null;
      return;
    }

    try {
      const parsed = JSON.parse(sessionRaw);
      const sesion = parsed?.user && typeof parsed.user === 'object' ? parsed.user : parsed;

      const username =
        sesion?.username ||
        sesion?.usuario ||
        sesion?.nombreUsuario ||
        sesion?.userName ||
        '';

      const email = sesion?.email || sesion?.correo || '';
      const id = Number(
        sesion?.usuarioId ?? sesion?.UsuarioId ?? sesion?.vendedorId ?? sesion?.id ?? 0
      );

      this.vendedorUsername = typeof username === 'string' ? username.trim() : '';
      this.vendedorEmail = typeof email === 'string' ? email.trim() : '';
      this.vendedorId = id > 0 ? id : null;
    } catch {
      this.vendedorUsername = '';
      this.vendedorEmail = '';
      this.vendedorId = null;
    }
  }

  private async resolverVendedorId(): Promise<number | null> {
    this.cargarSesionActiva();
    if (this.vendedorId && this.vendedorId > 0) {
      return this.vendedorId;
    }

    if (!this.vendedorEmail && !this.vendedorUsername) {
      return null;
    }

    try {
      const usuarios = await firstValueFrom(this.http.get<any[]>(`${this.apiBase}/Usuario`));
      const encontrado = (usuarios || []).find((u) => {
        const correoApi = String(u.correo ?? u.Correo ?? '').trim().toLowerCase();
        const userApi = String(u.nombreUsuario ?? u.NombreUsuario ?? '').trim().toLowerCase();
        return (
          (this.vendedorEmail && correoApi === this.vendedorEmail.toLowerCase()) ||
          (this.vendedorUsername && userApi === this.vendedorUsername.toLowerCase())
        );
      });

      const idEncontrado = Number(encontrado?.usuarioId ?? encontrado?.UsuarioId ?? 0);
      if (idEncontrado > 0) {
        this.vendedorId = idEncontrado;
        return idEncontrado;
      }
    } catch (err) {
      console.error('No se pudo obtener el UsuarioId desde /api/Usuario:', err);
    }

    return null;
  }

  private async obtenerProductoIdCreado(
    resp: any,
    vendedorId: number,
    titulo: string,
    previewGlb: string
  ): Promise<number> {
    const directo = Number(
      resp?.productoId ??
        resp?.ProductoId ??
        resp?.id ??
        resp?.Id ??
        resp?.data?.productoId ??
        resp?.data?.ProductoId ??
        0
    );
    if (directo > 0) {
      return directo;
    }

    try {
      const productos = await firstValueFrom(this.http.get<any[]>(`${this.apiBase}/Producto`));
      const candidatos = (productos || []).filter((p) => {
        const pVend = Number(p.vendedorId ?? p.VendedorId ?? 0);
        const pTit = String(p.titulo ?? p.Titulo ?? '').trim();
        const pGlb = String(p.enlaceGlb ?? p.EnlaceGlb ?? '').trim();
        return pVend === vendedorId && pTit === titulo && (!previewGlb || pGlb === previewGlb);
      });

      if (candidatos.length > 0) {
        candidatos.sort(
          (a, b) =>
            Number(b.productoId ?? b.ProductoId ?? 0) - Number(a.productoId ?? a.ProductoId ?? 0)
        );
        return Number(candidatos[0].productoId ?? candidatos[0].ProductoId ?? 0);
      }
    } catch (err) {
      console.error('No se pudo resolver el productoId recién creado:', err);
    }

    return 0;
  }

  get formatosActivos(): FormatoArchivo3D[] {
    return this.formatosOpciones.filter((fmt) => this.formatosSeleccionados[fmt]);
  }

  onToggleFormato(formato: FormatoArchivo3D, checked: boolean): void {
    this.formatosSeleccionados[formato] = checked;
    if (!checked) {
      this.enlacesDescarga[formato] = '';
    }
  }

  cerrarModalError(): void {
    this.modalErrorMensaje = null;
  }

  onClickPublicar(): void {
    this.mensajeExito = null;

    if (!this.nombreModelo.trim()) {
      this.modalErrorMensaje = 'Debes ingresar el nombre del modelo 3D.';
      return;
    }

    if (this.precio === null || this.precio <= 0) {
      this.modalErrorMensaje = 'Ingresa un precio válido mayor a 0.';
      return;
    }

    if (!this.urlPreviewGlb.trim()) {
      this.modalErrorMensaje =
        'Debes ingresar el link de GitHub del modelo en .glb para la previsualización.';
      return;
    }

    if (!this.descripcion.trim()) {
      this.modalErrorMensaje = 'Debes escribir una descripción del modelo.';
      return;
    }

    if (this.formatosActivos.length === 0) {
      this.modalErrorMensaje =
        'Debes marcar al menos una casilla de tipo de archivo disponible (por ejemplo FBX o GLB) para poder publicar.';
      return;
    }

    for (const fmt of this.formatosActivos) {
      if (!this.enlacesDescarga[fmt]?.trim()) {
        this.modalErrorMensaje = `Debes ingresar el enlace de descarga correspondiente al formato ${fmt}.`;
        return;
      }
    }

    if (this.terminosAceptados) {
      this.enviarPublicacion();
      return;
    }

    this.mostrarModalTerminos = true;
  }

  aceptarTerminosYPublicar(): void {
    this.terminosAceptados = true;
    this.mostrarModalTerminos = false;
    this.enviarPublicacion();
  }

  rechazarTerminos(): void {
    this.terminosAceptados = false;
    this.mostrarModalTerminos = false;
    this.modalErrorMensaje =
      'Marcaste "No acepto". Debes aceptar los Términos y Condiciones de RenderVault para publicar el modelo.';
  }

  private async enviarPublicacion(): Promise<void> {
    this.enviando = true;
    this.modalErrorMensaje = null;
    this.mensajeExito = null;
    this.cdr.detectChanges();

    const vendedorIdValido = await this.resolverVendedorId();
    if (!vendedorIdValido) {
      this.enviando = false;
      this.modalErrorMensaje =
        'Debes iniciar sesión con una cuenta registrada en la base de datos para poder publicar un modelo.';
      this.cdr.detectChanges();
      return;
    }

    const tituloLimpio = this.nombreModelo.trim();
    const descripcionLimpia = this.descripcion.trim();
    const previewGlb = this.urlPreviewGlb.trim();
    const fbxLink = this.formatosSeleccionados.FBX ? this.enlacesDescarga.FBX.trim() : '';
    const glbLink = this.formatosSeleccionados.GLB ? this.enlacesDescarga.GLB.trim() : '';
    const objLink = this.formatosSeleccionados.OBJ ? this.enlacesDescarga.OBJ.trim() : '';

    const payloadProducto = {
      productoId: 0,
      vendedorId: vendedorIdValido,
      titulo: tituloLimpio,
      descripcion: descripcionLimpia,
      precio: Number(this.precio),
      enlaceFbx: '',
      enlaceObj: '',
      enlaceGlb: previewGlb,
      poligonos: 0
    };

    try {
      const resp: any = await firstValueFrom(
        this.http.post<any>(`${this.apiBase}/Producto`, payloadProducto)
      );

      const numErrorProd = Number(resp?.numeroError ?? resp?.NumeroError ?? 0);
      const mensajeServidor = String(
        resp?.respuesta ?? resp?.Respuesta ?? resp?.mensaje ?? resp?.resultado ?? resp?.message ?? ''
      );
      const falloExplicito =
        numErrorProd < 0 ||
        resp?.exito === false ||
        resp?.success === false ||
        resp?.ok === false ||
        (mensajeServidor &&
          !mensajeServidor.toLowerCase().includes('correctamente') &&
          !mensajeServidor.toLowerCase().includes('éxito') &&
          !mensajeServidor.toLowerCase().includes('exito'));

      if (falloExplicito) {
        this.enviando = false;
        this.modalErrorMensaje =
          mensajeServidor || 'La base de datos rechazó el registro del producto.';
        this.cdr.detectChanges();
        return;
      }

      const productoIdCreado = await this.obtenerProductoIdCreado(
        resp,
        vendedorIdValido,
        tituloLimpio,
        previewGlb
      );

      if (productoIdCreado <= 0) {
        this.enviando = false;
        this.modalErrorMensaje =
          'El producto se creó, pero no se pudo obtener su ID para registrar los enlaces de descarga.';
        this.cdr.detectChanges();
        return;
      }

      const payloadEnlace = {
        enlaceId: 0,
        productoId: productoIdCreado,
        enlaceFbx: fbxLink,
        enlaceGlb: glbLink,
        enlaceObj: objLink
      };

      const respEnlace: any = await firstValueFrom(
        this.http.post<any>(`${this.apiBase}/EnlaceDescarga`, payloadEnlace)
      );

      const numErrorEnlace = Number(respEnlace?.numeroError ?? respEnlace?.NumeroError ?? 0);
      const msgEnlace = String(
        respEnlace?.respuesta ?? respEnlace?.Respuesta ?? respEnlace?.mensaje ?? ''
      );

      if (numErrorEnlace < 0) {
        this.enviando = false;
        this.modalErrorMensaje =
          msgEnlace || 'El producto se guardó, pero hubo un error al registrar los enlaces de descarga.';
        this.cdr.detectChanges();
        return;
      }

      this.enviando = false;
      this.mensajeExito =
        msgEnlace || mensajeServidor || '¡Modelo 3D y enlaces de descarga registrados correctamente en RenderVault!';
      this.limpiarFormularioConservandoTerminos();
      this.cdr.detectChanges();
    } catch (err: any) {
      console.error('Error al publicar modelo en la API:', err);
      this.enviando = false;
      this.modalErrorMensaje =
        err?.error?.mensaje ||
        err?.error?.title ||
        `Error ${err?.status || 'de red'} al publicar el modelo en la base de datos.`.trim();
      this.cdr.detectChanges();
    }
  }

  private limpiarFormularioConservandoTerminos(): void {
    this.nombreModelo = '';
    this.precio = null;
    this.urlPreviewGlb = '';
    this.descripcion = '';
    for (const fmt of this.formatosOpciones) {
      this.formatosSeleccionados[fmt] = false;
      this.enlacesDescarga[fmt] = '';
    }
  }
}