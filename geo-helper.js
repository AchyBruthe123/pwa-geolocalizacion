// geo-helper.js - Módulo reutilizable de geolocalización en Vanilla JS

function traducirErrorGeolocalizacion(error) {
  switch (error.code) {
    case 1: // error.PERMISSION_DENIED
      return 'Permiso de ubicación denegado. Puedes ingresar tu zona manualmente.';
    case 2: // error.POSITION_UNAVAILABLE
      return 'No fue posible determinar tu ubicación (señal GPS o Wi-Fi no disponible).';
    case 3: // error.TIMEOUT
      return 'Se agotó el tiempo de espera intentando obtener las coordenadas.';
    default:
      return 'Ocurrió un error inesperado al consultar la ubicación.';
  }
}

function obtenerUbicacionActual(opcionesPersonalizadas) {
  const opciones = Object.assign(
    {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 30000 // Acepta una lectura reciente de hasta 30 segundos
    },
    opcionesPersonalizadas
  );

  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Este navegador no soporta la API de Geolocalización.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        resolve({
          latitud: posicion.coords.latitude,
          longitud: posicion.coords.longitude,
          precisionMetros: Math.round(posicion.coords.accuracy),
          timestamp: posicion.timestamp
        });
      },
      (error) => {
        reject(new Error(traducirErrorGeolocalizacion(error)));
      },
      opciones
    );
  });
}

function consultarEstadoPermisoGeo() {
  if (!('permissions' in navigator)) {
    return Promise.resolve('prompt');
  }

  return navigator.permissions.query({ name: 'geolocation' })
    .then((resultado) => resultado.state) // 'granted', 'denied' o 'prompt'
    .catch(() => 'prompt');
}

// ---------------------------------------------------------------------------
// Ampliación del módulo: diagnóstico de precisión
// ---------------------------------------------------------------------------
// coords.accuracy llega en metros. Estos umbrales permiten traducir ese dato
// técnico a un mensaje comprensible para el usuario final.
var GEO_UMBRAL_ALTA = 30;   // <= 30 m  -> GPS de alta precisión
var GEO_UMBRAL_MEDIA = 150; // <= 150 m -> precisión media

function clasificarPrecisionGeo(precisionMetros) {
  if (typeof precisionMetros !== 'number' || isNaN(precisionMetros)) {
    return {
      nivel: 'desconocida',
      etiqueta: 'Sin dato de precisión',
      detalle: 'El navegador no reportó el margen de error de esta lectura.'
    };
  }

  if (precisionMetros <= GEO_UMBRAL_ALTA) {
    return {
      nivel: 'alta',
      etiqueta: 'GPS de alta precisión',
      detalle: 'Margen bajo (±' + Math.round(precisionMetros) + ' m): lectura compatible con GPS o una red densa.'
    };
  }

  if (precisionMetros <= GEO_UMBRAL_MEDIA) {
    return {
      nivel: 'media',
      etiqueta: 'Precisión media',
      detalle: 'Margen intermedio (±' + Math.round(precisionMetros) + ' m): GPS con poca señal o triangulación Wi-Fi.'
    };
  }

  return {
    nivel: 'aproximada',
    etiqueta: 'Ubicación aproximada',
    detalle: 'Margen alto (±' + Math.round(precisionMetros) + ' m): típico de Wi-Fi o dirección IP, común en equipos sin GPS.'
  };
}

// Envuelve obtenerUbicacionActual() y añade el diagnóstico listo para pintar.
function obtenerUbicacionConDiagnostico(opcionesPersonalizadas) {
  return obtenerUbicacionActual(opcionesPersonalizadas).then(function (ubicacion) {
    return Object.assign({}, ubicacion, {
      diagnostico: clasificarPrecisionGeo(ubicacion.precisionMetros)
    });
  });
}