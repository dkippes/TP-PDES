package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.compra.CompraRepository
import com.aterrizAR.backend.model.Compra
import com.aterrizAR.backend.model.Comprador
import com.aterrizAR.backend.paquete.PaqueteRepository
import com.aterrizAR.backend.paquete.ResultadoVentaVuelos
import com.aterrizAR.backend.paquete.VueloClient
import com.aterrizAR.backend.usuario.UsuarioRepository
import org.slf4j.LoggerFactory
import org.springframework.context.annotation.Profile
import org.springframework.stereotype.Component
import java.time.LocalDate
import java.util.UUID

/** Compras demo de los últimos dos meses: cada una vende lugares reales en flying-service para que la disponibilidad cierre. */
@Component
@Profile("dev")
class DevComprasSeeder(
    private val usuarioRepository: UsuarioRepository,
    private val compraRepository: CompraRepository,
    private val paqueteRepository: PaqueteRepository,
    private val vueloClient: VueloClient,
) {
    private val logger = LoggerFactory.getLogger(javaClass)

    fun seed() {
        // El paquete demo es el más antiguo con ese hotel, aunque un agente haya cargado otro igual.
        val paquetes = paqueteRepository.findAll().sortedBy { it.id }
        val porHotel = { hotel: String -> paquetes.firstOrNull { it.hotel.nombre == hotel } }
        val hoy = LocalDate.now()
        for (demo in COMPRAS) {
            // Clave fija: reiniciar no duplica la compra y flying-service no vuelve a vender el lugar.
            val operacionId = operacion("compra:${demo.correo}:${demo.hotel}")
            if (compraRepository.findByOperacionId(operacionId) != null) continue
            val paquete = porHotel(demo.hotel) ?: continue
            val comprador = usuarioRepository.findByCorreo(demo.correo)?.perfil as? Comprador ?: continue
            when (vueloClient.vender(operacionId, listOf(paquete.vueloIdaId, paquete.vueloVueltaId))) {
                ResultadoVentaVuelos.VENDIDA -> Unit
                ResultadoVentaVuelos.RECHAZADA -> continue
                ResultadoVentaVuelos.SERVICIO_NO_DISPONIBLE -> {
                    logger.warn("No se cargaron compras demo: flying-service no está disponible. Se reintentará al reiniciar.")
                    return
                }
            }
            compraRepository.save(
                Compra(
                    operacionId = operacionId,
                    precio = paquete.precio,
                    fecha = hoy.minusDays(demo.diasAtras),
                    paquete = paquete,
                    agencia = paquete.agencia,
                    comprador = comprador,
                ),
            )
        }
        porHotel(AGOTADO)?.let { agotar(it.vueloIdaId) }
    }

    // Los lugares que quedan se venden por otros canales de la aerolínea: así el paquete más pedido se ve agotado.
    private fun agotar(vueloId: Long) {
        val lugares = vueloClient.findDisponibilidad(vueloId) ?: return
        for (lugar in 1..lugares) {
            if (vueloClient.vender(operacion("agotado:$vueloId:$lugar"), listOf(vueloId)) != ResultadoVentaVuelos.VENDIDA) return
        }
    }

    private fun operacion(clave: String): UUID = UUID.nameUUIDFromBytes("aterrizar-demo:$clave".toByteArray())

    private data class CompraDemo(val correo: String, val hotel: String, val diasAtras: Long)

    private companion object {
        const val AGOTADO = "Hotel del Lago"

        val COMPRAS = listOf(
            CompraDemo("lucia.fernandez@gmail.com", "Hotel del Lago", 55),
            CompraDemo("lucia.fernandez@gmail.com", "Hotel Madrid Centro", 40),
            CompraDemo("lucia.fernandez@gmail.com", "Lodge Valle de Uco", 12),
            CompraDemo("lucia.fernandez@gmail.com", "Hotel Córdoba Centro", 3),
            CompraDemo("martin.gomez@gmail.com", "Hotel del Lago", 50),
            CompraDemo("martin.gomez@gmail.com", "Hotel Fin del Mundo", 30),
            CompraDemo("martin.gomez@gmail.com", "Hotel Copacabana Mar", 8),
            CompraDemo("sofia.rodriguez@gmail.com", "Hotel Copacabana Mar", 45),
            CompraDemo("sofia.rodriguez@gmail.com", "Hotel del Lago", 20),
            CompraDemo("sofia.rodriguez@gmail.com", "Hotel Providencia", 15),
            CompraDemo("sofia.rodriguez@gmail.com", "Hotel Córdoba Centro", 6),
            CompraDemo("sofia.rodriguez@gmail.com", "Lodge Valle de Uco", 2),
            CompraDemo("joaquin.perez@gmail.com", "Hotel Córdoba Centro", 35),
            CompraDemo("joaquin.perez@gmail.com", "Refugio Cerro Catedral", 25),
            CompraDemo("valentina.lopez@gmail.com", "Hotel Madrid Centro", 28),
            CompraDemo("valentina.lopez@gmail.com", "Hotel del Lago", 10),
            CompraDemo("usuario@gmail.com", "Hotel del Lago", 18),
            CompraDemo("usuario@gmail.com", "Lodge Valle de Uco", 9),
            CompraDemo("usuario@gmail.com", "Hotel Córdoba Centro", 4),
        )
    }
}
