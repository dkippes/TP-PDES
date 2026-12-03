package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.compra.CompraRepository
import com.aterrizAR.backend.model.Roles
import com.aterrizAR.backend.paquete.PaqueteRepository
import com.aterrizAR.backend.paquete.PaqueteService
import com.aterrizAR.backend.paquete.ResultadoVentaVuelos
import com.aterrizAR.backend.paquete.VueloClient
import com.aterrizAR.backend.usuario.UsuarioRepository
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.data.domain.PageRequest
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.transaction.annotation.Transactional
import java.time.LocalDate

@SpringBootTest(properties = ["spring.datasource.url=jdbc:h2:mem:dev_compras_seed_test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1"])
@ActiveProfiles("test", "dev")
@Transactional
class DevComprasSeederTest {
    @Autowired lateinit var seeder: DevDataSeeder
    @Autowired lateinit var usuarioRepository: UsuarioRepository
    @Autowired lateinit var passwordEncoder: PasswordEncoder
    @Autowired lateinit var compraRepository: CompraRepository
    @Autowired lateinit var paqueteRepository: PaqueteRepository
    @Autowired lateinit var paqueteService: PaqueteService
    @MockitoBean lateinit var vueloClient: VueloClient

    @Test
    fun `demo buyers have their own names and can log in`() {
        FlyingServiceFalso(vueloClient).instalar()

        seeder.run()

        for ((correo, nombre) in COMPRADORES) {
            val usuario = requireNotNull(usuarioRepository.findByCorreo(correo)) { correo }
            assertEquals(nombre, "${usuario.nombre} ${usuario.apellido}")
            assertEquals(Roles.COMPRADOR, usuario.perfil.roleName)
            assertTrue(passwordEncoder.matches("12345678", usuario.passwordHash))
        }
    }

    @Test
    fun `demo purchases over the last two months sell real seats and feed the admin reports`() {
        val flying = FlyingServiceFalso(vueloClient).instalar()

        seeder.run()

        val compras = compraRepository.findAll()
        assertEquals(19, compras.size)
        val hoy = LocalDate.now()
        assertTrue(compras.all { !it.fecha.isAfter(hoy) && !it.fecha.isBefore(hoy.minusDays(60)) })
        assertTrue(compras.map { it.fecha }.distinct().size > 10)
        for (compra in compras) {
            assertEquals(compra.paquete.precio, compra.precio)
            assertEquals(compra.paquete.agencia.id, compra.agencia.id)
            assertEquals(listOf(compra.paquete.vueloIdaId, compra.paquete.vueloVueltaId), flying.ventas[compra.operacionId])
        }
        // Una compra por comprador y paquete: cada compra puede tener su propia valoración del paquete.
        assertEquals(compras.size, compras.map { it.comprador.id to it.paquete.id }.distinct().size)
        val usuario = requireNotNull(usuarioRepository.findByCorreo("usuario@gmail.com"))
        assertEquals(3, compras.count { it.comprador.id == usuario.perfil.id })

        val top = PageRequest.of(0, 5)
        val porUsuario = compraRepository.findUsuariosConMasCompras(top)
        assertEquals(5, porUsuario.size)
        assertTrue(porUsuario.map { it.totalCompras }.distinct().size >= 3)
        assertEquals("Bariloche", compraRepository.findDestinosMasVendidos(top).first().destino)
        val porAgencia = compraRepository.findAgenciasConMasVentas(top)
        assertEquals(3, porAgencia.size)
        assertEquals("Viajes del Sur", porAgencia.first().nombre)
    }

    @Test
    fun `the most bought package sells out while the other Bariloche option stays available`() {
        FlyingServiceFalso(vueloClient).instalar()

        seeder.run()

        val disponibilidad = paqueteService.findAll().associate { it.hotel.nombre to it.disponibilidad }
        assertEquals(0, disponibilidad["Hotel del Lago"])
        assertTrue(disponibilidad.filterKeys { it != "Hotel del Lago" }.values.all { (it ?: 0) > 0 }) { disponibilidad.toString() }
    }

    @Test
    fun `repeated startup neither duplicates purchases nor sells more seats`() {
        val flying = FlyingServiceFalso(vueloClient).instalar()
        seeder.run()
        val compras = compraRepository.findAll().map { it.id }.toSet()
        val lugares = flying.disponibilidad.toMap()

        seeder.run()
        seeder.run()

        assertEquals(compras, compraRepository.findAll().map { it.id }.toSet())
        assertEquals(lugares, flying.disponibilidad)
    }

    @Test
    fun `purchases are skipped while flight service cannot sell, without blocking the catalog`() {
        FlyingServiceFalso(vueloClient).instalar(ventaForzada = ResultadoVentaVuelos.SERVICIO_NO_DISPONIBLE)

        seeder.run()

        assertEquals(8, paqueteRepository.count())
        assertEquals(0, compraRepository.count())
    }

    private companion object {
        val COMPRADORES = mapOf(
            "lucia.fernandez@gmail.com" to "Lucía Fernández",
            "martin.gomez@gmail.com" to "Martín Gómez",
            "sofia.rodriguez@gmail.com" to "Sofía Rodríguez",
            "joaquin.perez@gmail.com" to "Joaquín Pérez",
            "valentina.lopez@gmail.com" to "Valentina López",
        )
    }
}
