const REGEX = {
	email: {
		regex: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
		replace_for: "[EMAIL]",
	},
	phone: {
		regex: /\+\d(?:[ -]?\d){7,14}\b|\b[6789](?:[ -]?\d){8}\b/g,
		replace_for: "[TELEFONO]",
	},
};

export const hidePersonalData = (text: string): string => {
	/*
		el problema de hacerlo uno por uno es que tengo 2 fuentes de la verdad, el objeto REGEX 
		y el .replace de los text.

		para evitar esto u que siempre sea el REGEX, necesito hacer un for_of y que solo me salte
		un error si cambio el contrato del objeto regex

		text = text.replace(REGEX.email.regex, REGEX.email.replace_for);
		text = text.replace(REGEX.phone.regex, REGEX.phone.replace_for);
	
		!milla extra

		la siguiente milla sería que 2 modelos distintois (y a ser posible en local para evitar
		filtraciones de datos de identidad) revisaran en los cvs tanto el nombre del usuario
		como la dirección.

		ssi queremos guardar los logs para ver cómo los modelos han contestado, tendremos que evitar
		guardar esa infomación sensible en la db y lo único que asegura eliminar el nombre y la 
		dirección antes de que le llegue al llm los datos sensibles es que alguien revise y elimine
		aquello que un regex no podría tener como es el nombre y la dirección ya que si los cvs no
		siguen un estandar concreto, no podemos predecir dónde van a aparecer por lo ques esto es
		lo que harían los modelos locales, eliminar data sensuble que no se va a subir a los servidore
		de los preoveedores para que sólo se suva el cv normalizado y con las sustituciones pertinentes.

		esos modelos locales podrían ser midllewares que crees con langchain y que llemen a modelos 
		locales.
	*/

	for (const { regex, replace_for } of Object.values(REGEX)) {
		text = text.replace(regex, replace_for);
	}

	return text;
};
