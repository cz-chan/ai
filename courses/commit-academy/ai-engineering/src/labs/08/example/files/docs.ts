export type Documento = { text: string; location: string; vector: number[] };

export const docs: Documento[] = [
	{ text: "Envío en 24-48 h", location: "ENVÍOS", vector: [1, 1] },
	{ text: "Seguimiento del pedido", location: "ENVÍOS", vector: [1.5, 1.2] },
	{ text: "Envío gratis desde 50 €", location: "ENVÍOS", vector: [0.8, 1.6] },
	{ text: "Envío internacional", location: "ENVÍOS", vector: [1.3, 0.6] },

	{ text: "Pago con tarjeta", location: "PAGOS", vector: [8, 1] },
	{ text: "Pago en cuotas", location: "PAGOS", vector: [8.5, 1.5] },
	{ text: "Pago con Bizum", location: "PAGOS", vector: [7.6, 0.7] },
	{ text: "Factura de la compra", location: "PAGOS", vector: [8.2, 2] },

	{ text: "Devolución en 30 días", location: "DEVOLUCIONES", vector: [4.5, 7] },
	{ text: "Reembolso en 5 días", location: "DEVOLUCIONES", vector: [5, 7.5] },
	{ text: "Cambio de talla", location: "DEVOLUCIONES", vector: [4, 7.4] },
	{ text: "Garantía de 2 años", location: "DEVOLUCIONES", vector: [4.8, 6.4] },
];

export const question = { text: "¿Dónde está mi pedido?", vector: [1.4, 1.0] };
