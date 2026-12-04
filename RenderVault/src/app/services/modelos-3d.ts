import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { delay } from 'rxjs/operators';

export type FormatoArchivo3D = 'GLB' | 'FBX' | 'OBJ';

export interface EnlaceDescargaFormato {
  formato: FormatoArchivo3D;
  urlDescarga: string;
}

export interface NuevoModelo3DPayload {
  nombre: string;
  precio: number;
  urlPreviewGlb: string;
  descripcion: string;
  formatosDisponibles: FormatoArchivo3D[];
  enlacesDescarga: Record<string, string>;
  aceptoTerminos: boolean;
  fechaAceptacionTerminos?: string;
  vendedorUsername?: string;
  vendedorEmail?: string;
}

export interface RespuestaPublicacionModelo {
  ok: boolean;
  mensaje: string;
  modeloGuardado?: NuevoModelo3DPayload & { id: string; creadoEn: string };
}

@Injectable({
  providedIn: 'root',
})
export class Modelos3dService {
  private readonly STORAGE_KEY = 'rendervault_modelos_publicados';

  // =========================================================================
  // PLANTILLA PARA COMPAÑERO (CONEXIÓN A API .NET 8 / BASE DE DATOS)
  // -------------------------------------------------------------------------
  // 1. Inyectar HttpClient en el constructor:
  //    constructor(private http: HttpClient) {}
  // 2. Reemplazar el cuerpo de `publicarModelo` por un POST a tu API:
  //    return this.http.post<RespuestaPublicacionModelo>(
  //      `${environment.apiUrl}/api/modelos`, // <-- Ajustar ruta real de tu controlador
  //      payload
  //    );
  // 3. Mapear los campos de `NuevoModelo3DPayload` (incluyendo vendedorUsername
  //    y vendedorEmail) a las columnas/DTO de la tabla en la base de datos
  //    (nombre, precio, preview_glb_url, descripcion, formatos_json / tabla
  //    intermedia, links_json, vendedor_username, etc.).
  // =========================================================================

  publicarModelo(payload: NuevoModelo3DPayload): Observable<RespuestaPublicacionModelo> {
    const registro = {
      ...payload,
      id: `mdl_${Date.now()}`,
      creadoEn: new Date().toISOString(),
    };

    // Respaldo temporal en localStorage mientras se conecta la base de datos real
    const actuales = this.obtenerModelosLocales();
    actuales.unshift(registro);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(actuales));

    return of({
      ok: true,
      mensaje: 'Modelo 3D publicado correctamente (plantilla local lista para BD).',
      modeloGuardado: registro,
    }).pipe(delay(400));
  }

  obtenerModelosLocales(): Array<NuevoModelo3DPayload & { id: string; creadoEn: string }> {
    try {
      const raw = localStorage.getItem(this.STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
}
