package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.paquete.ResultadoVentaVuelos
import com.aterrizAR.backend.paquete.VueloCatalogoDTO
import com.aterrizAR.backend.paquete.VueloClient
import org.mockito.ArgumentMatchers.any
import org.mockito.ArgumentMatchers.anyCollection
import org.mockito.ArgumentMatchers.anyList
import org.mockito.ArgumentMatchers.anyLong
import org.mockito.Mockito.doAnswer
import java.time.LocalDate
import java.util.UUID

/** Simula flying-service sobre el mock: ida y vuelta diarias a cada destino demo y venta de a un lugar por vuelo. */
class FlyingServiceFalso(private val vueloClient: VueloClient, lugares: Int = 20) {
    val vuelos = vuelosDiarios(lugares)
    val disponibilidad = vuelos.associate { it.id to it.disponibilidad }.toMutableMap()
    val ventas = mutableMapOf<UUID, List<Long>>()

    fun instalar(ventaForzada: ResultadoVentaVuelos? = null): FlyingServiceFalso {
        doAnswer { vuelos.map { it.copy(disponibilidad = disponibilidad.getValue(it.id)) } }.`when`(vueloClient).findAll()
        doAnswer { disponibilidad[it.getArgument<Long>(0)] }.`when`(vueloClient).findDisponibilidad(anyLong())
        doAnswer { invocation ->
            invocation.getArgument<Collection<Long>>(0).filter { it in disponibilidad }.associateWith { disponibilidad.getValue(it) }
        }.`when`(vueloClient).findDisponibilidades(anyCollection())
        // any() devuelve null y Kotlin lo rechaza en un UUID: el matcher queda registrado y se pasa un relleno.
        doAnswer { ventaForzada ?: vender(it.getArgument(0), it.getArgument(1)) }
            .`when`(vueloClient).vender(any(UUID::class.java) ?: UUID(0, 0), anyList())
        return this
    }

    // Igual que flying-service: repetir la operación no vende de nuevo, y se vende todo o nada.
    private fun vender(operacionId: UUID, vueloIds: List<Long>): ResultadoVentaVuelos {
        if (operacionId in ventas) return ResultadoVentaVuelos.VENDIDA
        if (vueloIds.any { (disponibilidad[it] ?: 0) <= 0 }) return ResultadoVentaVuelos.RECHAZADA
        vueloIds.forEach { disponibilidad[it] = disponibilidad.getValue(it) - 1 }
        ventas[operacionId] = vueloIds
        return ResultadoVentaVuelos.VENDIDA
    }

    companion object {
        val DESTINOS = listOf("Bariloche", "Córdoba", "Mendoza", "Salta", "Ushuaia", "Madrid", "Miami", "Río de Janeiro", "Santiago")

        fun vuelosDiarios(lugares: Int = 20): List<VueloCatalogoDTO> {
            val today = LocalDate.now()
            return DESTINOS.flatMapIndexed { index, destino ->
                (1..30).flatMap { dia ->
                    val id = (index * 100L + dia) * 2
                    listOf(
                        VueloCatalogoDTO(id, "Buenos Aires", destino, today.plusDays(dia.toLong()), lugares),
                        VueloCatalogoDTO(id + 1, destino, "Buenos Aires", today.plusDays(dia.toLong()), lugares),
                    )
                }
            }
        }
    }
}
