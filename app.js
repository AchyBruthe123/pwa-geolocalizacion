// Ejemplo de uso 1: Adjuntar coordenadas al enviar un reporte técnico
function enviarReporteConUbicacion(datosFormulario) {
  mostrarCargando('Obteniendo coordenadas...');

  return obtenerUbicacionActual({ enableHighAccuracy: true, timeout: 7000 })
    .then((ubicacion) => {
      const paqueteCompleto = Object.assign({}, datosFormulario, {
        coordenadas: ubicacion
      });
      console.log('Paquete listo para enviar o encolar en IndexedDB:', paqueteCompleto);
      renderizarResultadoUbicacion(ubicacion);
    })
    .catch((error) => {
      console.warn('[Geo] Fallback activado:', error.message);
      mostrarMensajeError(error.message);
      habilitarSelectorManualZona(); // Plan B sin bloquear al usuario
    });
}

// Ejemplo de uso 2: Lectura rápida de baja precisión para filtrar sucursales cercanas
function buscarSucursalesCercanas() {
  return obtenerUbicacionActual({ enableHighAccuracy: false, maximumAge: 60000 })
    .then((ubicacion) => {
      console.log(`Filtrando sucursales cerca de ${ubicacion.latitud}, ${ubicacion.longitud}`);
    });
}

/* ==========================================================================
   GeoPWA · Controlador de la interfaz
   --------------------------------------------------------------------------
   Los dos ejemplos de arriba siguen funcionando sin tocarlos: las funciones
   que usan (mostrarCargando, renderizarResultadoUbicacion, mostrarMensajeError
   y habilitarSelectorManualZona) se implementan aquí.

   Regla técnica respetada en todo el archivo:
     · Cero async/await: toda la asincronía con Promise + .then() + .catch().
     · Cero librerías externas.
     · Rutas relativas.
   ========================================================================== */

/* --------------------------------------------------------------------------
   Referencias al DOM y estado de la aplicación
   -------------------------------------------------------------------------- */

var GeoApp = {
  refs: {},
  plataforma: null,
  diag: { permiso: 'desconocido' },
  consentimiento: 'pendiente',
  instalacion: null
};

function $(id) {
  return document.getElementById(id);
}

/* --------------------------------------------------------------------------
   Detección de plataforma
   -------------------------------------------------------------------------- */

function detectarPlataforma() {
  var ua = navigator.userAgent || '';
  var maxTouch = navigator.maxTouchPoints || 0;

  // iPadOS 13+ se presenta como Macintosh; el táctil lo delata.
  var esIPadOS = /Macintosh/.test(ua) && maxTouch > 1;
  var esIOS = /iPhone|iPad|iPod/.test(ua) || esIPadOS;
  var esAndroid = /Android/.test(ua);
  var esMovil = esIOS || esAndroid || /Mobile|Windows Phone|IEMobile|Opera Mini/i.test(ua);

  return {
    esMovil: esMovil,
    esIOS: esIOS,
    esAndroid: esAndroid,
    maxTouch: maxTouch,
    nombre: esIOS ? 'iOS / iPadOS' : esAndroid ? 'Android' : 'Escritorio / laptop'
  };
}

// Opciones adaptativas: en móvil se pide GPS de alta precisión; en equipos
// sin chip satelital se prioriza Wi-Fi/IP y un tiempo de espera mayor para
// reducir los TIMEOUT (ver guía de la práctica).
function opcionesGeoPara(plataforma) {
  if (plataforma && plataforma.esMovil) {
    return { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 };
  }
  return { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 };
}

/* --------------------------------------------------------------------------
   Zonas manuales (Plan B obligatorio)
   -------------------------------------------------------------------------- */

var ZONAS_MANUALES = [
  { nombre: 'Ciudad de México · Centro', lat: 19.4326, lon: -99.1332 },
  { nombre: 'Ciudad de México · Polanco', lat: 19.4284, lon: -99.1906 },
  { nombre: 'Ciudad de México · Coyoacán', lat: 19.3454, lon: -99.1625 },
  { nombre: 'Guadalajara · Centro', lat: 20.6736, lon: -103.3440 },
  { nombre: 'Monterrey · Centro', lat: 25.6714, lon: -100.3091 },
  { nombre: 'Puebla · Centro', lat: 19.0433, lon: -98.1983 },
  { nombre: 'Querétaro · Centro', lat: 20.5931, lon: -100.3900 },
  { nombre: 'Mérida · Centro', lat: 20.9674, lon: -89.6237 },
  { nombre: 'Cancún · Centro', lat: 21.1619, lon: -86.8515 },
  { nombre: 'Tijuana · Centro', lat: 32.5225, lon: -117.0180 },
  { nombre: 'León · Centro', lat: 21.1227, lon: -101.6820 },
  { nombre: 'Toluca · Centro', lat: 19.2826, lon: -99.6557 },
  { nombre: 'Oaxaca · Centro', lat: 17.0606, lon: -96.7253 },
  { nombre: 'Veracruz · Centro', lat: 19.1738, lon: -96.1342 },
  { nombre: 'Culiacán · Centro', lat: 24.8091, lon: -107.3940 }
];

function poblarZonasManuales() {
  var select = GeoApp.refs.selectZona;
  if (!select) return;

  var fragmento = document.createDocumentFragment();
  ZONAS_MANUALES.forEach(function (zona) {
    var opcion = document.createElement('option');
    opcion.value = zona.lat + ',' + zona.lon;
    opcion.textContent = zona.nombre;
    fragmento.appendChild(opcion);
  });
  select.appendChild(fragmento);
}

function buscarZonaManual(lat, lon) {
  for (var i = 0; i < ZONAS_MANUALES.length; i++) {
    if (ZONAS_MANUALES[i].lat === lat && ZONAS_MANUALES[i].lon === lon) {
      return ZONAS_MANUALES[i];
    }
  }
  return null;
}

/* --------------------------------------------------------------------------
   Estados de la tarjeta de resultado
   -------------------------------------------------------------------------- */

function ocultarEstadosResultado() {
  var refs = GeoApp.refs;
  [refs.estadoVacio, refs.estadoCargando, refs.estadoResultado, refs.estadoError].forEach(function (el) {
    if (el) el.hidden = true;
  });
}

function mostrarCargando(mensaje) {
  var refs = GeoApp.refs;
  ocultarEstadosResultado();
  if (!refs.estadoCargando) return;

  refs.estadoCargando.hidden = false;
  if (refs.textoCargando) refs.textoCargando.textContent = mensaje || 'Obteniendo ubicación…';
  if (refs.detalleCargando) {
    refs.detalleCargando.textContent = 'El diálogo del sistema puede aparecer ahora. Puede tardar unos segundos según la señal.';
  }
  if (refs.badgePrecision) refs.badgePrecision.hidden = true;
  if (refs.tarjetaResultado) refs.tarjetaResultado.setAttribute('data-nivel', 'cargando');
}

function mostrarMensajeError(mensaje) {
  var refs = GeoApp.refs;
  ocultarEstadosResultado();
  if (!refs.estadoError) return;

  refs.estadoError.hidden = false;
  if (refs.textoError) refs.textoError.textContent = mensaje || 'Ocurrió un error inesperado al consultar la ubicación.';
  if (refs.pistaError) refs.pistaError.textContent = pistaDeError();
  if (refs.badgePrecision) refs.badgePrecision.hidden = true;
  if (refs.tarjetaResultado) refs.tarjetaResultado.setAttribute('data-nivel', 'error');
}

function pistaDeError() {
  var p = GeoApp.plataforma;
  if (p && p.esMovil) {
    return 'Revisa que la ubicación del sistema esté activada y que estés en un lugar despejado. También puedes elegir una zona manual.';
  }
  return 'Este equipo probablemente no tiene GPS. La estimación por Wi-Fi o IP puede fallar o agotar el tiempo de espera (TIMEOUT): elige una zona manual para continuar.';
}

function renderizarResultadoUbicacion(ubicacion, meta) {
  var refs = GeoApp.refs;
  if (!refs.estadoResultado) return;

  ubicacion = ubicacion || {};
  meta = meta || {};

  var esManual = meta.origen === 'manual' || ubicacion.origen === 'manual';
  var precision = typeof ubicacion.precisionMetros === 'number' && !isNaN(ubicacion.precisionMetros)
    ? ubicacion.precisionMetros
    : null;
  var diagnostico = ubicacion.diagnostico || clasificarPrecisionGeo(precision);

  ocultarEstadosResultado();
  refs.estadoResultado.hidden = false;
  if (refs.badgePrecision) refs.badgePrecision.hidden = false;

  if (esManual) {
    if (refs.badgePrecision) {
      refs.badgePrecision.textContent = 'Zona manual';
      refs.badgePrecision.className = 'tag tag--manual';
    }
    if (refs.bloquePrecision) refs.bloquePrecision.hidden = true;
    if (refs.bloqueManual) refs.bloqueManual.hidden = false;
    if (refs.manualZonaNombre) refs.manualZonaNombre.textContent = meta.nombreZona || 'Zona de referencia';
    if (refs.valorOrigen) refs.valorOrigen.textContent = 'Selector manual';
  } else {
    if (refs.badgePrecision) {
      refs.badgePrecision.textContent = diagnostico.etiqueta;
      refs.badgePrecision.className = 'tag tag--' + diagnostico.nivel;
    }
    if (refs.bloquePrecision) refs.bloquePrecision.hidden = false;
    if (refs.bloqueManual) refs.bloqueManual.hidden = true;

    if (refs.valorPrecision) {
      refs.valorPrecision.textContent = precision === null ? '--' : String(precision);
    }
    if (refs.detallePrecision) refs.detallePrecision.textContent = diagnostico.detalle;

    if (refs.meterFill) {
      if (precision === null) {
        refs.meterFill.style.width = '0%';
        refs.meterFill.className = 'meter__fill meter__fill--desconocida';
      } else {
        var porcentaje = Math.max(3, Math.min(100, (precision / 300) * 100));
        refs.meterFill.style.width = porcentaje.toFixed(1) + '%';
        refs.meterFill.className = 'meter__fill meter__fill--' + diagnostico.nivel;
      }
    }
    if (refs.valorOrigen) {
      refs.valorOrigen.textContent = meta.estrategia ? 'Dispositivo · ' + meta.estrategia : 'Sensor del dispositivo';
    }
  }

  if (refs.valorLat) refs.valorLat.textContent = formatearCoordenada(ubicacion.latitud);
  if (refs.valorLon) refs.valorLon.textContent = formatearCoordenada(ubicacion.longitud);
  if (refs.valorHora) refs.valorHora.textContent = formatearFecha(ubicacion.timestamp);
  if (refs.enlaceMapa) refs.enlaceMapa.href = crearEnlaceMapa(ubicacion.latitud, ubicacion.longitud, esManual ? 12 : 16);
  if (refs.tarjetaResultado) refs.tarjetaResultado.setAttribute('data-nivel', esManual ? 'manual' : diagnostico.nivel);
}

/* --------------------------------------------------------------------------
   Plan B: selector manual de zona
   -------------------------------------------------------------------------- */

function habilitarSelectorManualZona(desplazar) {
  var refs = GeoApp.refs;
  if (!refs.tarjetaManual) return;

  refs.tarjetaManual.hidden = false;

  if (desplazar !== false) {
    if (typeof refs.tarjetaManual.scrollIntoView === 'function') {
      refs.tarjetaManual.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    window.setTimeout(function () {
      if (refs.selectZona) refs.selectZona.focus({ preventScroll: true });
    }, 420);
  }
}

function ocultarSelectorManual() {
  if (GeoApp.refs.tarjetaManual) GeoApp.refs.tarjetaManual.hidden = true;
}

function usarZonaManual() {
  var refs = GeoApp.refs;
  var select = refs.selectZona;
  if (!select) return;

  var valor = select.value;
  if (!valor) {
    mostrarToast('Selecciona una zona de la lista para continuar.');
    select.focus();
    return;
  }

  var partes = valor.split(',');
  var lat = Number(partes[0]);
  var lon = Number(partes[1]);

  if (isNaN(lat) || isNaN(lon)) {
    mostrarToast('La zona seleccionada no es válida.');
    return;
  }

  var zona = buscarZonaManual(lat, lon);
  var nombreZona = zona ? zona.nombre : 'Zona seleccionada';

  renderizarResultadoUbicacion(
    { latitud: lat, longitud: lon, precisionMetros: null, timestamp: Date.now(), origen: 'manual' },
    { origen: 'manual', nombreZona: nombreZona }
  );

  marcarConsentimiento('fallback');
  mostrarToast('Zona aplicada: ' + nombreZona);
  enfocarResultado();
}

function enfocarResultado() {
  var refs = GeoApp.refs;
  if (!refs.tarjetaResultado) return;
  var angosto = window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
  if (angosto && typeof refs.tarjetaResultado.scrollIntoView === 'function') {
    refs.tarjetaResultado.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

/* --------------------------------------------------------------------------
   Pre-permiso UX: estado visual de la tarjeta de consentimiento
   -------------------------------------------------------------------------- */

function marcarConsentimiento(estado) {
  var refs = GeoApp.refs;
  GeoApp.consentimiento = estado;
  var tag = refs.tagConsentimiento;
  if (!tag) return;

  if (estado === 'concedido') {
    tag.textContent = 'Permiso concedido';
    tag.className = 'tag tag--ok';
  } else if (estado === 'fallback') {
    tag.textContent = 'Plan B activo';
    tag.className = 'tag tag--warn';
  } else {
    tag.textContent = 'Pre-permiso';
    tag.className = 'tag tag--info';
  }
}

function bloquearBotonPrincipal(cargando) {
  var refs = GeoApp.refs;
  if (!refs.btnPermitir) return;

  refs.btnPermitir.disabled = cargando;
  refs.btnPermitir.classList.toggle('is-loading', cargando);
  refs.btnPermitir.setAttribute('aria-busy', cargando ? 'true' : 'false');
  if (refs.btnPermitirTexto) {
    refs.btnPermitirTexto.textContent = cargando
      ? 'Solicitando…'
      : (GeoApp.consentimiento === 'concedido' ? 'Actualizar ubicación' : 'Usar mi ubicación');
  }
}

/* --------------------------------------------------------------------------
   Flujo principal: permiso -> diálogo nativo -> diagnóstico -> plan B
   -------------------------------------------------------------------------- */

function iniciarSolicitudUbicacion() {
  var refs = GeoApp.refs;
  var plataforma = GeoApp.plataforma || detectarPlataforma();
  GeoApp.plataforma = plataforma;

  if (!('geolocation' in navigator)) {
    mostrarMensajeError('Este navegador no soporta la API de Geolocalización.');
    habilitarSelectorManualZona();
    return;
  }

  if (window.isSecureContext === false) {
    mostrarMensajeError('La geolocalización requiere un contexto seguro: abre la app por HTTPS o en localhost.');
    habilitarSelectorManualZona();
    return;
  }

  var opciones = opcionesGeoPara(plataforma);

  bloquearBotonPrincipal(true);
  mostrarCargando('Consultando el estado del permiso…');

  // Paso 1: consulta de permiso (promesa reutilizable de geo-helper.js).
  // Se envuelve en Promise.resolve() para que un error síncrono también
  // se convierta en una promesa rechazada y caiga en el .catch() final.
  Promise.resolve()
    .then(function () {
      return consultarEstadoPermisoGeo();
    })
    .then(function (estado) {
      GeoApp.diag.permiso = estado;
      actualizarDiagnostico();

      // Si el usuario bloqueó el permiso no lanzamos el diálogo nativo:
      // vamos directo al plan B.
      if (estado === 'denied') {
        throw new Error('El permiso de ubicación está bloqueado en este navegador. Puedes elegir tu zona manualmente.');
      }

      // Paso 2: la tarjeta explicativa ya se mostró antes; ahora sí lanzamos
      // navigator.geolocation.getCurrentPosition() envuelto en una promesa.
      mostrarCargando(plataforma.esMovil ? 'Buscando señal GPS…' : 'Estimando ubicación por Wi-Fi o IP…');
      return obtenerUbicacionConDiagnostico(opciones);
    })
    .then(function (ubicacion) {
      renderizarResultadoUbicacion(ubicacion, {
        origen: 'dispositivo',
        estrategia: plataforma.esMovil ? 'GPS de alta precisión' : 'Wi-Fi / IP'
      });
      ocultarSelectorManual();
      marcarConsentimiento('concedido');
      mostrarToast('Ubicación obtenida · ±' + ubicacion.precisionMetros + ' m');
      enfocarResultado();
    })
    .catch(function (error) {
      // Plan B obligatorio: denegación, TIMEOUT, POSITION_UNAVAILABLE, etc.
      var mensaje = (error && error.message) ? error.message : 'No fue posible obtener la ubicación.';
      console.warn('[Geo] Fallback activado:', mensaje);
      mostrarMensajeError(mensaje);
      habilitarSelectorManualZona();
      marcarConsentimiento('fallback');
      mostrarToast('No se pudo usar el GPS. Elige tu zona manual.');
    })
    .then(function () {
      bloquearBotonPrincipal(false);
    });
}

/* --------------------------------------------------------------------------
   Panel de diagnóstico del dispositivo
   -------------------------------------------------------------------------- */

function aplicarValorDiag(el, texto, tono) {
  if (!el) return;
  el.textContent = texto;
  el.className = 'diag__value' + (tono ? ' diag__value--' + tono : '');
}

function actualizarDiagnostico(cambios) {
  var refs = GeoApp.refs;
  if (cambios) Object.assign(GeoApp.diag, cambios);

  var d = GeoApp.diag || {};
  var p = GeoApp.plataforma || detectarPlataforma();
  GeoApp.plataforma = p;

  var apiOk = 'geolocation' in navigator;
  aplicarValorDiag(refs.diagApi, apiOk ? 'Disponible' : 'No disponible', apiOk ? 'ok' : 'bad');

  var seguro = window.isSecureContext !== false;
  var etiquetaSeguro;
  if (!seguro) {
    etiquetaSeguro = 'No · requiere HTTPS';
  } else if (location.protocol === 'https:') {
    etiquetaSeguro = 'Sí · HTTPS';
  } else if (location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname === '[::1]') {
    etiquetaSeguro = 'Sí · localhost';
  } else {
    etiquetaSeguro = 'Sí · contexto seguro';
  }
  aplicarValorDiag(refs.diagSeguro, etiquetaSeguro, seguro ? 'ok' : 'bad');

  var permiso = d.permiso || 'desconocido';
  var mapaPermiso = {
    granted: ['Concedido', 'ok'],
    denied: ['Denegado', 'bad'],
    prompt: ['Sin decidir', 'warn'],
    desconocido: ['Consultando…', 'warn']
  };
  var par = mapaPermiso[permiso] || [permiso, 'warn'];
  aplicarValorDiag(refs.diagPermiso, par[0], par[1]);

  aplicarValorDiag(refs.diagPlataforma, p.nombre + (p.maxTouch > 1 && !p.esMovil ? ' (táctil)' : ''), null);

  aplicarValorDiag(
    refs.diagEstrategia,
    p.esMovil ? 'GPS · enableHighAccuracy: true · timeout 12 s' : 'Wi-Fi/IP · enableHighAccuracy: false · timeout 15 s',
    null
  );

  if (refs.diagNota) {
    if (!apiOk) {
      refs.diagNota.textContent = 'Este navegador no expone navigator.geolocation. El selector manual de zona queda disponible como plan B.';
    } else if (!seguro) {
      refs.diagNota.textContent = 'La geolocalización exige HTTPS (o localhost). En GitHub Pages la app ya viaja por HTTPS.';
    } else if (p.esMovil) {
      refs.diagNota.textContent = 'En móvil priorizamos el GPS con alta precisión y un tiempo de espera de 12 s. Si el permiso falla o hay TIMEOUT, el selector manual sigue disponible.';
    } else {
      refs.diagNota.textContent = 'En equipos sin GPS priorizamos Wi-Fi/IP: desactivamos enableHighAccuracy y ampliamos el tiempo de espera para reducir los TIMEOUT. Espera márgenes de error mayores.';
    }
  }
}

function actualizarPistaPlataforma() {
  var refs = GeoApp.refs;
  if (!refs.pistaPlataforma) return;
  var p = GeoApp.plataforma || detectarPlataforma();

  if (!('geolocation' in navigator)) {
    refs.pistaPlataforma.textContent = 'Tu navegador no soporta geolocalización. Usa el selector manual de zona.';
  } else if (p.esMovil) {
    refs.pistaPlataforma.textContent = 'Detectamos un dispositivo móvil: se solicitará GPS de alta precisión. El diálogo del sistema aparecerá al pulsar el botón.';
  } else {
    refs.pistaPlataforma.textContent = 'Detectamos una laptop o equipo de escritorio: sin GPS se usará Wi-Fi/IP, con mayor margen de error.';
  }
}

function observarPermisoGeo() {
  if (!navigator.permissions || typeof navigator.permissions.query !== 'function') return;

  Promise.resolve()
    .then(function () {
      return navigator.permissions.query({ name: 'geolocation' });
    })
    .then(function (estado) {
      GeoApp.diag.permiso = estado.state;
      actualizarDiagnostico();
      estado.onchange = function () {
        GeoApp.diag.permiso = estado.state;
        actualizarDiagnostico();
        if (estado.state === 'denied') mostrarToast('Permiso de ubicación denegado. Puedes usar el plan B.');
      };
    })
    .catch(function () { /* navegadores que no permiten consultar el permiso */ });
}

/* --------------------------------------------------------------------------
   PWA: Service Worker, instalación y estado de conexión
   -------------------------------------------------------------------------- */

function registrarServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  navigator.serviceWorker.register('./sw.js')
    .then(function (registro) {
      console.log('[PWA] Service Worker registrado. Scope:', registro.scope);

      registro.addEventListener('updatefound', function () {
        var nuevo = registro.installing;
        if (!nuevo) return;

        nuevo.addEventListener('statechange', function () {
          if (nuevo.state === 'installed' && navigator.serviceWorker.controller) {
            mostrarToast('Nueva versión disponible.', 'Recargar', function () {
              window.location.reload();
            });
          }
        });
      });
    })
    .catch(function (error) {
      console.warn('[PWA] No se pudo registrar el Service Worker:', error);
    });
}

function configurarInstalacion() {
  var refs = GeoApp.refs;

  window.addEventListener('beforeinstallprompt', function (evento) {
    evento.preventDefault();
    GeoApp.instalacion = evento;
    if (refs.btnInstalar) refs.btnInstalar.hidden = false;
  });

  if (refs.btnInstalar) {
    refs.btnInstalar.addEventListener('click', function () {
      var evento = GeoApp.instalacion;
      if (!evento) return;

      refs.btnInstalar.disabled = true;
      evento.prompt();
      evento.userChoice
        .then(function (resultado) {
          if (resultado.outcome === 'accepted') mostrarToast('App instalada. ¡Listo!');
          GeoApp.instalacion = null;
          refs.btnInstalar.hidden = true;
          refs.btnInstalar.disabled = false;
        })
        .catch(function () {
          refs.btnInstalar.disabled = false;
        });
    });
  }

  window.addEventListener('appinstalled', function () {
    mostrarToast('GeoPWA se instaló en tu dispositivo.');
    if (refs.btnInstalar) refs.btnInstalar.hidden = true;
  });
}

function actualizarEstadoRed() {
  var refs = GeoApp.refs;
  var enLinea = navigator.onLine !== false;

  if (refs.textoRed) refs.textoRed.textContent = enLinea ? 'En línea' : 'Sin conexión';
  if (refs.estadoRed) refs.estadoRed.className = 'pill ' + (enLinea ? 'pill--online' : 'pill--offline');
}

/* --------------------------------------------------------------------------
   Toast accesible
   -------------------------------------------------------------------------- */

var toastTimer = null;

function mostrarToast(mensaje, accionTexto, accion) {
  var refs = GeoApp.refs;
  if (!refs.toast) return;

  if (refs.toastTexto) refs.toastTexto.textContent = mensaje;

  if (refs.toastAccion) {
    if (accionTexto && typeof accion === 'function') {
      refs.toastAccion.hidden = false;
      refs.toastAccion.textContent = accionTexto;
      refs.toastAccion.onclick = function () {
        ocultarToast();
        accion();
      };
    } else {
      refs.toastAccion.hidden = true;
      refs.toastAccion.onclick = null;
    }
  }

  refs.toast.hidden = false;
  window.requestAnimationFrame(function () {
    refs.toast.classList.add('is-visible');
  });

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(ocultarToast, 4500);
}

function ocultarToast() {
  var toast = GeoApp.refs.toast;
  if (!toast) return;

  toast.classList.remove('is-visible');
  if (toastTimer) clearTimeout(toastTimer);
  window.setTimeout(function () {
    if (!toast.classList.contains('is-visible')) toast.hidden = true;
  }, 250);
}

/* --------------------------------------------------------------------------
   Formato y utilidades
   -------------------------------------------------------------------------- */

function formatearCoordenada(valor) {
  var numero = Number(valor);
  if (isNaN(numero)) return '--';
  return numero.toFixed(6);
}

function formatearFecha(timestamp) {
  var fecha = timestamp ? new Date(timestamp) : new Date();
  try {
    return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' }).format(fecha);
  } catch (e) {
    return fecha.toLocaleString();
  }
}

function crearEnlaceMapa(lat, lon, zoom) {
  var latitud = Number(lat);
  var longitud = Number(lon);
  if (isNaN(latitud) || isNaN(longitud)) return '#';
  var nivel = zoom || 16;
  return 'https://www.openstreetmap.org/?mlat=' + latitud + '&mlon=' + longitud +
    '#map=' + nivel + '/' + latitud + '/' + longitud;
}

/* --------------------------------------------------------------------------
   Inicialización
   -------------------------------------------------------------------------- */

function inicializarApp() {
  var refs = GeoApp.refs = {
    estadoRed: $('estadoRed'),
    textoRed: $('textoRed'),
    btnInstalar: $('btnInstalar'),

    tarjetaConsentimiento: $('tarjetaConsentimiento'),
    tagConsentimiento: $('tagConsentimiento'),
    btnPermitir: $('btnPermitir'),
    btnPermitirTexto: $('btnPermitirTexto'),
    btnManual: $('btnManual'),
    pistaPlataforma: $('pistaPlataforma'),

    tarjetaResultado: $('tarjetaResultado'),
    badgePrecision: $('badgePrecision'),
    estadoVacio: $('estadoVacio'),
    estadoCargando: $('estadoCargando'),
    textoCargando: $('textoCargando'),
    detalleCargando: $('detalleCargando'),
    estadoResultado: $('estadoResultado'),
    estadoError: $('estadoError'),
    textoError: $('textoError'),
    pistaError: $('pistaError'),
    btnErrorManual: $('btnErrorManual'),

    bloquePrecision: $('bloquePrecision'),
    valorPrecision: $('valorPrecision'),
    meterFill: $('meterFill'),
    detallePrecision: $('detallePrecision'),
    bloqueManual: $('bloqueManual'),
    manualZonaNombre: $('manualZonaNombre'),

    valorLat: $('valorLat'),
    valorLon: $('valorLon'),
    valorOrigen: $('valorOrigen'),
    valorHora: $('valorHora'),
    enlaceMapa: $('enlaceMapa'),
    btnReintentar: $('btnReintentar'),

    tarjetaManual: $('tarjetaManual'),
    selectZona: $('selectZona'),
    btnUsarZona: $('btnUsarZona'),

    diagApi: $('diagApi'),
    diagSeguro: $('diagSeguro'),
    diagPermiso: $('diagPermiso'),
    diagPlataforma: $('diagPlataforma'),
    diagEstrategia: $('diagEstrategia'),
    diagNota: $('diagNota'),

    toast: $('toast'),
    toastTexto: $('toastTexto'),
    toastAccion: $('toastAccion')
  };

  GeoApp.plataforma = detectarPlataforma();

  poblarZonasManuales();
  actualizarPistaPlataforma();
  actualizarDiagnostico();

  // Eventos
  if (refs.btnPermitir) refs.btnPermitir.addEventListener('click', iniciarSolicitudUbicacion);
  if (refs.btnManual) refs.btnManual.addEventListener('click', function () { habilitarSelectorManualZona(); });
  if (refs.btnErrorManual) refs.btnErrorManual.addEventListener('click', function () { habilitarSelectorManualZona(); });
  if (refs.btnUsarZona) refs.btnUsarZona.addEventListener('click', usarZonaManual);
  if (refs.btnReintentar) refs.btnReintentar.addEventListener('click', iniciarSolicitudUbicacion);

  window.addEventListener('online', function () {
    actualizarEstadoRed();
    mostrarToast('Conexión restaurada.');
  });
  window.addEventListener('offline', function () {
    actualizarEstadoRed();
    mostrarToast('Sin conexión. La app sigue disponible offline.');
  });

  actualizarEstadoRed();
  observarPermisoGeo();
  configurarInstalacion();
  registrarServiceWorker();

  // Casos sin soporte: mantenemos siempre el plan B.
  if (!('geolocation' in navigator)) {
    if (refs.btnPermitir) refs.btnPermitir.disabled = true;
    if (refs.btnPermitirTexto) refs.btnPermitirTexto.textContent = 'Geolocalización no disponible';
    habilitarSelectorManualZona(false);
    actualizarDiagnostico();
  } else if (window.isSecureContext === false) {
    mostrarToast('Abre la app por HTTPS para habilitar la geolocalización.');
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', inicializarApp);
} else {
  inicializarApp();
}