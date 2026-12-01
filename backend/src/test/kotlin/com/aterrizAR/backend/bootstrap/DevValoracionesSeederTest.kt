package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.compra.CompraRepository
import com.aterrizAR.backend.favorito.FavoritoRepository
import com.aterrizAR.backend.paquete.PaqueteRepository
import com.aterrizAR.backend.paquete.ResultadoVentaVuelos
import com.aterrizAR.backend.paquete.VueloClient
import com.aterrizAR.backend.usuario.UsuarioRepository
import com.aterrizAR.backend.valoracion.ValoracionRepository
import com.aterrizAR.backend.valoracion.ValoracionService
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.data.domain.PageRequest
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.transaction.annotation.Transactional
import java.time.Instant

@SpringBootTest(properties = ["spring.datasource.url=jdbc:h2:mem:dev_valoraciones_seed_test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1"])
@ActiveProfiles("test", "dev")
@Transactional
class DevValoracionesSeederTest {
    @Autowired lateinit var seeder: DevDataSeeder
    @Autowired lateinit var usuarioRepository: UsuarioRepository
    @Autowired lateinit var compraRepository: CompraRepository
    @Autowired lateinit var paqueteRepository: PaqueteRepository
    @Autowired lateinit var valoracionRepository: ValoracionRepository
    @Autowired lateinit var valoracionService: ValoracionService
    @Autowired lateinit var favoritoRepository: FavoritoRepository
    @MockitoBean lateinit var vueloClient: VueloClient

    @Test
    fun `demo reviews come from real purchases with comments and spread the destination ranking`() {
        FlyingServiceFalso(vueloClient).instalar()

        seeder.run()

        val valoraciones = valoracionRepository.findAll()
        assertEquals(15, valoraciones.size)
        val compras = compraRepository.findAll().map { it.comprador.id to it.paquete.id }.toSet()
        assertTrue(valoraciones.all { (it.comprador.id to it.paquete.id) in compras })
        assertTrue(valoraciones.all { it.puntaje in 0..10 && !it.comentario.isNullOrBlank() && !it.fecha.isAfter(Instant.now()) })
        assertTrue(valoraciones.map { it.puntaje }.distinct().size >= 5)

        val ranking = valoracionRepository.findDestinosMejorRankeados(PageRequest.of(0, 10))
        assertEquals(7, ranking.size)
        assertEquals("Ushuaia", ranking.first().destino)
        assertEquals("Córdoba", ranking.last().destino)
        val lago = paqueteRepository.findAll().single { it.hotel.nombre == "Hotel del Lago" }
        val publicas = valoracionService.listarPublicas(requireNotNull(lago.id))
        assertEquals(5, publicas.total)
        assertEquals(9.0, publicas.promedio)
    }

    @Test
    fun `the demo buyer has a review to show, purchases left to review and favorites`() {
        FlyingServiceFalso(vueloClient).instalar()

        seeder.run()

        val comprador = requireNotNull(usuarioRepository.findByCorreo("usuario@gmail.com")).perfil
        val compradorId = requireNotNull(comprador.id)
        val comprados = compraRepository.findAllDelComprador(compradorId).map { it.paquete.hotel.nombre }.toSet()
        val valorados = valoracionRepository.findAllByComprador_IdOrderByFechaDescIdDesc(compradorId).map { it.paquete.hotel.nombre }
        assertEquals(listOf("Hotel del Lago"), valorados)
        assertEquals(setOf("Lodge Valle de Uco", "Hotel Córdoba Centro"), comprados - valorados.toSet())
        val favoritos = favoritoRepository.findAllDelComprador(compradorId).map { it.paquete.hotel.nombre }.toSet()
        assertEquals(setOf("Hotel Fin del Mundo", "Hotel Madrid Centro", "Refugio Cerro Catedral"), favoritos)
    }

    @Test
    fun `repeated startup keeps edited reviews and does not duplicate reviews or favorites`() {
        FlyingServiceFalso(vueloClient).instalar()
        seeder.run()
        val editada = valoracionRepository.findAll().first()
        editada.puntaje = 3
        editada.comentario = "Editada a mano"
        valoracionRepository.saveAndFlush(editada)
        val favoritos = favoritoRepository.count()

        seeder.run()
        seeder.run()

        assertEquals(15, valoracionRepository.count())
        assertEquals(favoritos, favoritoRepository.count())
        val actual = valoracionRepository.findById(requireNotNull(editada.id)).orElseThrow()
        assertEquals(3, actual.puntaje)
        assertEquals("Editada a mano", actual.comentario)
    }

    @Test
    fun `without purchases there are no demo reviews but favorites are still added`() {
        FlyingServiceFalso(vueloClient).instalar(ventaForzada = ResultadoVentaVuelos.SERVICIO_NO_DISPONIBLE)

        seeder.run()

        assertEquals(0, valoracionRepository.count())
        assertEquals(3, favoritoRepository.count())
    }
}
