# language: es
Característica: Compra y valoración de un paquete

  Escenario: El comprador compra un paquete y lo valora desde Mis compras
    Dado que el comprador inicia sesión y accede al catálogo
    Cuando confirma la compra del paquete a "Bariloche"
    Y abre Mis compras desde la confirmación
    Y valora el viaje con 9 puntos y el comentario "El hotel y los vuelos estuvieron excelentes."
    Entonces la compra muestra el puntaje 9 y el comentario "El hotel y los vuelos estuvieron excelentes."
