# Lektrico

Conecte sus cargadores **Lektrico** (1P7K, 3P22K) y sus contadores de energía (EM, 3EM) a Gladys,
por su API local: sin nube y sin cuenta.

> **Desarrollada sin el hardware: sus comentarios son bienvenidos.** La integración sigue la API
> local tal como la usan la biblioteca oficial `lektricowifi` y la integración de Home Assistant, y
> se prueba contra un dispositivo simulado. Cuéntenos en el foro de Gladys cómo se comporta con el
> suyo.

## Lo que obtiene

Para cada cargador:

- estado del conector y estado de la carga (cargando, coche conectado, en pausa…);
- coche enchufado, potencia de carga, corriente y tensión (por fase en un 3P22K);
- energía de la sesión en curso y energía total del cargador (Gladys calcula el consumo a partir de
  este índice);
- límite de corriente, bloqueo, temperatura interna, lo que limita la corriente, errores activos;
- en línea o no.

Para cada contador de energía: potencia total, potencia por fase (3EM), corriente y tensión. Un
contador en la acometida ve la inyección de paneles solares como una potencia negativa.

## Requisitos

- Gladys 5.2.0 o posterior.
- Un cargador o contador Lektrico en la misma red local que Gladys, con una **dirección IP fija**
  (una reserva DHCP en su router).

## Configuración

1. Instale la integración: **Integraciones → Instalar desde GitHub**, dirección
   `https://github.com/guim31/gladys-lektrico`.
2. En **Direcciones IP de los dispositivos**, introduzca la dirección de cada cargador y contador,
   separadas por comas.
3. Elija el **intervalo de actualización** (30 segundos por defecto). Un cargador responde a cuatro
   peticiones por lectura: no baje de lo que su red soporta con holgura.
4. Active **Permitir órdenes de carga** solo si quiere controlar la carga desde Gladys (ver más
   abajo).
5. Elija el **idioma de los nombres de las funciones**: los nombres se fijan al añadir un
   dispositivo.
6. Abra la pestaña **Descubrimiento** y añada sus dispositivos.

El botón **Probar la conexión** indica, para cada dirección, el modelo y el número de serie que
responden.

## Órdenes de carga

Están **desactivadas por defecto**, porque una orden, una escena o un asistente de voz puede cortar
la carga de un coche que usted necesita a la mañana siguiente. Una vez activado **Permitir órdenes
de carga**:

- el interruptor **Carga** inicia (`charge.start`) o detiene (`charge.stop`) la carga; iniciar
  también autoriza un cargador que espera una tarjeta RFID;
- el **Límite de corriente** ajusta la corriente dinámica, 0 (pausa) o de 6 a 32 A; no se guarda en
  el cargador y puede sustituirla el equilibrado de carga de un contador Lektrico;
- **Cargador bloqueado** bloquea o desbloquea el cargador.

Mientras las órdenes estén desactivadas, estas funciones siguen visibles pero cada orden se rechaza
con un mensaje.

## Escenas

Disparadores:

- **Lektrico: coche enchufado**: se acaba de enchufar un coche. Variable: el nombre del cargador.
- **Lektrico: carga terminada**: el coche ha dejado de consumir por sí mismo (lleno, o su propio
  límite). Una pausa desde la app, Gladys o la programación no cuenta. Variables: energía cargada
  en kWh, nombre del cargador.

Acción **Orden de carga Lektrico**: iniciar o detener la carga, o cargar ya pese a la programación
configurada en la app Lektrico. Requiere **Permitir órdenes de carga**. El límite de corriente y el
bloqueo se ajustan con la acción habitual «Controlar un dispositivo».

## Panel

El widget **Lektrico** muestra un dispositivo elegido en sus ajustes:

- para un cargador: potencia, energía de la sesión y límite de corriente (en directo), estado, lo
  que limita la corriente y errores, y luego los botones **Iniciar**, **Detener**,
  **Bloquear/Desbloquear** y **Límite de corriente**, solo cuando las órdenes están permitidas; el
  ajuste **Ocultar** puede quitarlos uno a uno, así como el bloque de estado;
- para un contador: la potencia, y la potencia por fase en un 3EM.

## Límites

- Desarrollada sin el hardware: las respuestas de los dispositivos proceden de la biblioteca y de
  las pruebas de Home Assistant. Algunos detalles pueden variar con su firmware.
- Sin descubrimiento automático: Gladys funciona en un entorno aislado sin mDNS. Introduzca las
  direcciones.
- No cubierto: modo de autenticación, brillo de los LED, forzado monofásico de un 3P22K, modo de
  equilibrado de carga, actualización del firmware. Use la app Lektrico para ello.
- El 1P7K y el EM son monofásicos: tienen una sola corriente y una sola tensión.
- Lektrico no documenta ningún límite de peticiones; la integración lee cada dispositivo una vez
  por intervalo.

## Solución de problemas

- **Sin respuesta**: compruebe la dirección, que el dispositivo está en la red y que nada impide a
  Gladys alcanzarlo (Wi-Fi o VLAN separados).
- **No es un cargador ni un contador Lektrico**: otro dispositivo responde en esa dirección.
- **Orden rechazada**: ¿está activado **Permitir órdenes de carga**? ¿Está el cargador en línea y
  no actualizando su firmware?
- Registros detallados: ponga el `LOG_LEVEL` de la integración en `debug`.

## Créditos

Basada en el trabajo de Lektrico en la biblioteca `lektricowifi` (MIT) y en la integración
`lektrico` de Home Assistant (Apache 2.0). Sin relación con Lektrico.
