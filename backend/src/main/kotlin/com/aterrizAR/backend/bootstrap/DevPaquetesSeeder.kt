package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.hotel.HotelRepository
import com.aterrizAR.backend.model.Agencia
import com.aterrizAR.backend.model.Hotel
import com.aterrizAR.backend.paquete.PaqueteRepository
import com.aterrizAR.backend.paquete.PaqueteRequest
import com.aterrizAR.backend.paquete.PaqueteService
import com.aterrizAR.backend.paquete.VueloClient
import org.slf4j.LoggerFactory
import org.springframework.context.annotation.Profile
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClientException
import java.time.LocalDate

@Component
@Profile("dev")
class DevPaquetesSeeder(
    private val hotelRepository: HotelRepository,
    private val paqueteRepository: PaqueteRepository,
    private val paqueteService: PaqueteService,
    private val vueloClient: VueloClient,
) {
    private val logger = LoggerFactory.getLogger(javaClass)

    fun seed(sur: Agencia, andina: Agencia, horizonte: Agencia) {
        // Precios en USD por persona con vuelo y hotel; salida elige entre las próximas fechas para no repetir la misma.
        val demos = listOf(
            PaqueteDemo("Bariloche", "Hotel del Lago", "Argentina", "hotel-del-lago.jpg", 890f, sur, salida = 0, noches = 4),
            PaqueteDemo("Bariloche", "Refugio Cerro Catedral", "Argentina", "refugio-cerro-catedral.jpg", 1090f, horizonte, salida = 3, noches = 6),
            PaqueteDemo("Córdoba", "Hotel Córdoba Centro", "Argentina", "hotel-cordoba-centro.jpg", 420f, sur, salida = 0, noches = 3),
            PaqueteDemo("Mendoza", "Lodge Valle de Uco", "Argentina", "lodge-valle-de-uco.jpg", 780f, andina, salida = 1, noches = 4),
            PaqueteDemo("Ushuaia", "Hotel Fin del Mundo", "Argentina", "hotel-fin-del-mundo.jpg", 1290f, horizonte, salida = 1, noches = 5),
            PaqueteDemo("Madrid", "Hotel Madrid Centro", "España", "hotel-madrid-centro.jpg", 2390f, andina, salida = 0, noches = 9),
            PaqueteDemo("Río de Janeiro", "Hotel Copacabana Mar", "Brasil", "hotel-copacabana-mar.jpg", 1150f, sur, salida = 1, noches = 6),
            PaqueteDemo("Santiago", "Hotel Providencia", "Chile", "hotel-providencia.jpg", 820f, andina, salida = 3, noches = 3),
        )
        // Hoteles demo creados antes de que tuvieran foto: se completan aunque flying-service no responda.
        for (demo in demos) {
            val hotel = hotelRepository.findByNombreAndPais(demo.hotel, demo.pais) ?: continue
            if (hotel.foto.isBlank()) hotelRepository.save(Hotel(id = hotel.id, nombre = hotel.nombre, pais = hotel.pais, foto = demo.fotoUrl))
        }
        val vuelos = try {
            vueloClient.findAll()
                .filter { it.disponibilidad > 0 && !it.fecha.isBefore(LocalDate.now()) }
                .sortedBy { it.fecha }
        } catch (exception: RestClientException) {
            logger.warn("No se cargaron paquetes demo: flying-service no está disponible. Se reintentará al reiniciar.")
            return
        }

        for (demo in demos) {
            val ida = vuelos.filter { it.origen == ORIGEN && it.destino == demo.destino }.getOrNull(demo.salida) ?: continue
            val vuelta = vuelos.firstOrNull {
                it.origen == demo.destino && it.destino == ORIGEN && !it.fecha.isBefore(ida.fecha.plusDays(demo.noches))
            } ?: continue
            val hotel = hotelRepository.findByNombreAndPais(demo.hotel, demo.pais)
                ?: hotelRepository.save(Hotel(nombre = demo.hotel, pais = demo.pais, foto = demo.fotoUrl))
            // La identidad demo no depende de las fechas: reiniciar otro día no duplica el paquete.
            if (paqueteRepository.existsByAgencia_IdAndHotel_IdAndDestinoAndOrigen(
                    requireNotNull(demo.agencia.id), requireNotNull(hotel.id), demo.destino, ORIGEN,
                )
            ) continue

            paqueteService.create(
                PaqueteRequest(
                    precio = demo.precio,
                    vueloIdaId = ida.id,
                    vueloVueltaId = vuelta.id,
                    hotelId = requireNotNull(hotel.id),
                    agenciaId = requireNotNull(demo.agencia.id),
                    destino = demo.destino,
                    origen = ORIGEN,
                    fechaInicial = ida.fecha,
                    fechaFinal = vuelta.fecha,
                ),
            )
        }
    }

    private data class PaqueteDemo(
        val destino: String,
        val hotel: String,
        val pais: String,
        val foto: String,
        val precio: Float,
        val agencia: Agencia,
        val salida: Int,
        val noches: Long,
    ) {
        // El front sirve las fotos demo desde front/public/img/hoteles.
        val fotoUrl get() = "/img/hoteles/$foto"
    }

    private companion object {
        const val ORIGEN = "Buenos Aires"
    }
}
