package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.compra.CompraRepository
import com.aterrizAR.backend.favorito.FavoritoRepository
import com.aterrizAR.backend.model.Comprador
import com.aterrizAR.backend.model.Favorito
import com.aterrizAR.backend.model.Paquete
import com.aterrizAR.backend.model.Valoracion
import com.aterrizAR.backend.paquete.PaqueteRepository
import com.aterrizAR.backend.usuario.UsuarioRepository
import com.aterrizAR.backend.valoracion.ValoracionRepository
import org.springframework.context.annotation.Profile
import org.springframework.stereotype.Component
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId

/** Reseñas demo sobre las compras demo y favoritos del comprador demo; nunca pisa lo que se editó a mano. */
@Component
@Profile("dev")
class DevValoracionesSeeder(
    private val usuarioRepository: UsuarioRepository,
    private val compraRepository: CompraRepository,
    private val paqueteRepository: PaqueteRepository,
    private val valoracionRepository: ValoracionRepository,
    private val favoritoRepository: FavoritoRepository,
) {
    fun seed() {
        val paquetes = paqueteRepository.findAll().sortedBy { it.id }
        val porHotel = { hotel: String -> paquetes.firstOrNull { it.hotel.nombre == hotel } }
        for (demo in VALORACIONES) {
            val paquete = porHotel(demo.hotel) ?: continue
            val comprador = comprador(demo.correo) ?: continue
            val compradorId = requireNotNull(comprador.id)
            val paqueteId = requireNotNull(paquete.id)
            if (valoracionRepository.findByComprador_IdAndPaquete_Id(compradorId, paqueteId) != null) continue
            // Igual que en la app: solo valora quien compró el paquete, unos días después de comprarlo.
            val compra = compraRepository.findAllDelComprador(compradorId).firstOrNull { it.paquete.id == paqueteId } ?: continue
            val fecha = compra.fecha.plusDays(DIAS_HASTA_RESENIA).atTime(LocalTime.NOON).atZone(ZoneId.systemDefault()).toInstant()
            valoracionRepository.save(
                Valoracion(
                    puntaje = demo.puntaje,
                    comentario = demo.comentario,
                    paquete = paquete,
                    comprador = comprador,
                    fecha = minOf(fecha, Instant.now()),
                ),
            )
        }
        val comprador = comprador(COMPRADOR_DEMO) ?: return
        FAVORITOS.mapNotNull(porHotel).forEach { favoritoIfMissing(comprador, it) }
    }

    private fun comprador(correo: String) = usuarioRepository.findByCorreo(correo)?.perfil as? Comprador

    private fun favoritoIfMissing(comprador: Comprador, paquete: Paquete) {
        if (favoritoRepository.existsByComprador_IdAndPaquete_Id(requireNotNull(comprador.id), requireNotNull(paquete.id))) return
        favoritoRepository.save(Favorito(comprador = comprador, paquete = paquete))
    }

    private data class ValoracionDemo(val correo: String, val hotel: String, val puntaje: Int, val comentario: String)

    private companion object {
        const val DIAS_HASTA_RESENIA = 2L
        const val COMPRADOR_DEMO = "usuario@gmail.com"

        // Un destino nuevo para soñar, el otro Bariloche (el del Lago está agotado) y uno internacional.
        val FAVORITOS = listOf("Hotel Fin del Mundo", "Refugio Cerro Catedral", "Hotel Madrid Centro")

        // Quedan sin reseñar las compras más recientes y dos de usuario@gmail.com, para valorar en vivo.
        val VALORACIONES = listOf(
            ValoracionDemo("lucia.fernandez@gmail.com", "Hotel del Lago", 10, "Increíble la vista al lago desde la habitación. El desayuno, de diez."),
            ValoracionDemo("martin.gomez@gmail.com", "Hotel del Lago", 9, "Muy buena ubicación para subir al Cerro Catedral. Volvería sin dudar."),
            ValoracionDemo("sofia.rodriguez@gmail.com", "Hotel del Lago", 8, "Hermoso todo, aunque el traslado desde el aeropuerto tardó bastante."),
            ValoracionDemo("valentina.lopez@gmail.com", "Hotel del Lago", 9, "Lo reservé de un día para el otro y salió todo perfecto."),
            ValoracionDemo("usuario@gmail.com", "Hotel del Lago", 9, "Hermoso lugar y la atención del hotel fue excelente."),
            ValoracionDemo("joaquin.perez@gmail.com", "Refugio Cerro Catedral", 7, "Lindo refugio, pero la calefacción anduvo mal las primeras noches."),
            ValoracionDemo("lucia.fernandez@gmail.com", "Hotel Madrid Centro", 8, "El hotel está en plena Gran Vía. El vuelo es largo, pero valió la pena."),
            ValoracionDemo("valentina.lopez@gmail.com", "Hotel Madrid Centro", 10, "Mi primer viaje a Europa y salió impecable. Muy recomendable."),
            ValoracionDemo("lucia.fernandez@gmail.com", "Lodge Valle de Uco", 9, "Las bodegas cerca del lodge son imperdibles. Muy tranquilo."),
            ValoracionDemo("martin.gomez@gmail.com", "Hotel Fin del Mundo", 10, "El tren del Fin del Mundo y el Canal Beagle, inolvidables."),
            ValoracionDemo("sofia.rodriguez@gmail.com", "Hotel Copacabana Mar", 7, "La playa es espectacular; la habitación, algo chica para el precio."),
            ValoracionDemo("martin.gomez@gmail.com", "Hotel Copacabana Mar", 6, "Llovió casi todos los días y el hotel no tenía mucho para hacer adentro."),
            ValoracionDemo("sofia.rodriguez@gmail.com", "Hotel Providencia", 8, "Cómodo para recorrer Santiago caminando. Buen desayuno."),
            ValoracionDemo("joaquin.perez@gmail.com", "Hotel Córdoba Centro", 5, "Correcto para un fin de semana, aunque la habitación daba a una avenida ruidosa."),
            ValoracionDemo("sofia.rodriguez@gmail.com", "Hotel Córdoba Centro", 7, "Buena relación precio-calidad y muy céntrico."),
        )
    }
}
