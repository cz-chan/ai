/**
 * La base de conocimiento de los ejemplos: la documentación de Lumen Bikes,
 * una tienda inventada de bicis eléctricas. Como es inventada, el modelo no
 * puede saber nada de ella si no se lo damos.
 *
 * Cada documento es corto, así que cada uno es un solo chunk (el chunking es del módulo 4).
 */

export type DocumentCorpus = {
	id: string;
	title: string;
	source: string;
	date: string;
	text: string;
};

export const CORPUS: DocumentCorpus[] = [
	{
		id: "devoluciones-2026",
		title: "Política de devoluciones",
		source: "politicas/devoluciones.md",
		date: "2026-03-01",
		text:
			"Puedes devolver una bici en los 30 días siguientes a la entrega, siempre que tenga menos de 50 km. " +
			"El reembolso se hace en el mismo método de pago en un plazo de 10 días desde que recibimos la bici. " +
			"La recogida es gratuita en la península.",
	},
	{
		id: "devoluciones-2024",
		title: "Política de devoluciones (versión anterior)",
		source: "politicas/devoluciones-2024.md",
		date: "2024-01-15",
		text:
			"Puedes devolver una bici en los 14 días siguientes a la entrega. " +
			"Los gastos de recogida corren a cargo del cliente.",
	},
	{
		id: "envios",
		title: "Envíos",
		source: "ayuda/envios.md",
		date: "2026-02-10",
		text:
			"Enviamos a la península en 3 a 5 días laborables, gratis en pedidos de más de 500 €. " +
			"A Baleares tarda unos 7 días laborables. De momento no enviamos a Canarias, Ceuta ni Melilla.",
	},
	{
		id: "garantia",
		title: "Garantía",
		source: "politicas/garantia.md",
		date: "2025-11-20",
		text:
			"El cuadro tiene 5 años de garantía y el motor, 3 años. " +
			"La batería tiene 2 años de garantía o 500 ciclos de carga, lo que llegue antes.",
	},
	{
		id: "cuidado-bateria",
		title: "Cuidado de la batería",
		source: "ayuda/bateria.md",
		date: "2025-09-05",
		text:
			"Para alargar la vida de la batería, cárgala entre el 20 % y el 80 % en el uso diario. " +
			"Si no vas a usar la bici en semanas, guárdala con la batería al 50 % y en un sitio fresco.",
	},
	{
		id: "soporte",
		title: "Atención al cliente",
		source: "ayuda/contacto.md",
		date: "2026-01-08",
		text:
			"Atendemos por chat y por email de lunes a viernes, de 9:00 a 18:00. " +
			"Los fines de semana solo respondemos a avisos de seguridad.",
	},
	{
		id: "modelos",
		title: "Nuestros modelos",
		source: "catalogo/modelos.md",
		date: "2026-02-01",
		text:
			"Lumen City: bici urbana con la batería B500 de Voltara, 1.290 €. " +
			"Lumen Trail: bici de montaña con la batería B700 de Voltara, 1.890 €. " +
			"Lumen Cargo: bici de carga con la batería K9 de Kestrel Power, 2.450 €.",
	},
	{
		id: "proveedores",
		title: "Proveedores",
		source: "catalogo/proveedores.md",
		date: "2025-12-12",
		text:
			"Voltara fabrica nuestras baterías B500 y B700 en Valencia. " +
			"Kestrel Power fabrica la batería K9 en Taiwán.",
	},
	{
		id: "aviso-b500",
		title: "Aviso de seguridad de la batería B500",
		source: "avisos/b500.md",
		date: "2026-04-02",
		text:
			"Algunas baterías B500 fabricadas en marzo de 2026 pueden calentarse en exceso durante la carga. " +
			"Si tu batería es de ese lote, deja de cargarla y pide una revisión gratuita.",
	},
	{
		id: "financiacion",
		title: "Financiación",
		source: "ayuda/financiacion.md",
		date: "2026-01-20",
		text: "Puedes pagar en 12 meses sin intereses las compras de más de 600 €.",
	},
];
