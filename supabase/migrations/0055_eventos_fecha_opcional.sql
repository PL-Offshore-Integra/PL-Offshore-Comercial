-- Una feria puede no tener fecha asignada todavia.
--
-- Casi todas se repiten cada anio. Cuando pasa la edicion y la del anio que
-- viene aun no se anuncio, dejar la fecha vieja engana: parece que sigue en
-- pie. Sin fecha, el calendario la muestra como "Sin fecha asignada" y el
-- dashboard no la toma como proxima.
alter table comercial.eventos alter column fecha drop not null;
