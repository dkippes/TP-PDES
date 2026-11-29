package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.agencia.AgenciaRepository
import com.aterrizAR.backend.hotel.HotelRepository
import com.aterrizAR.backend.model.Agente
import com.aterrizAR.backend.model.Hotel
import com.aterrizAR.backend.model.Roles
import com.aterrizAR.backend.paquete.PaqueteRepository
import com.aterrizAR.backend.paquete.VueloCatalogoDTO
import com.aterrizAR.backend.paquete.VueloClient
import com.aterrizAR.backend.usuario.UsuarioRepository
import org.junit.jupiter.api.Assertions.assertEquals
import org.junit.jupiter.api.Assertions.assertNotEquals
import org.junit.jupiter.api.Assertions.assertTrue
import org.junit.jupiter.api.Test
import org.mockito.ArgumentMatchers.anyLong
import org.mockito.Mockito.`when`
import org.mockito.Mockito.doReturn
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.context.annotation.AnnotationConfigApplicationContext
import org.springframework.http.MediaType
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.test.context.ActiveProfiles
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.client.ResourceAccessException
import java.time.LocalDate

@SpringBootTest(properties = ["spring.datasource.url=jdbc:h2:mem:dev_users_seed_test;MODE=PostgreSQL;DB_CLOSE_DELAY=-1"])
@AutoConfigureMockMvc
@ActiveProfiles("test", "dev")
@Transactional
class DevDataSeederTest {
    @Autowired lateinit var seeder: DevDataSeeder
    @Autowired lateinit var usuarioRepository: UsuarioRepository
    @Autowired lateinit var passwordEncoder: PasswordEncoder
    @Autowired lateinit var mockMvc: MockMvc
    @Autowired lateinit var agenciaRepository: AgenciaRepository
    @Autowired lateinit var paqueteRepository: PaqueteRepository
    @Autowired lateinit var hotelRepository: HotelRepository
    @MockitoBean lateinit var vueloClient: VueloClient

    @Test
    fun `startup creates demo accounts with hashed passwords and login roles`() {
        for ((correo, role) in mapOf(
            "admin@gmail.com" to Roles.ADMINISTRADOR,
            "usuario@gmail.com" to Roles.COMPRADOR,
            "agente@gmail.com" to Roles.AGENTE,
            "agente.andino@gmail.com" to Roles.AGENTE,
            "agente.horizonte@gmail.com" to Roles.AGENTE,
        )) {
            val usuario = requireNotNull(usuarioRepository.findByCorreo(correo))
            assertEquals(role, usuario.perfil.roleName)
            assertNotEquals("12345678", usuario.passwordHash)
            assertTrue(passwordEncoder.matches("12345678", usuario.passwordHash))

            mockMvc.perform(
                post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                    .content("""{"correo":"$correo","password":"12345678"}"""),
            ).andExpect(status().isOk)
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.role").value(role))
        }
    }

    @Test
    fun `repeated startup preserves accounts and their password hashes`() {
        val original = listOf("admin@gmail.com", "usuario@gmail.com").associateWith {
            requireNotNull(usuarioRepository.findByCorreo(it))
        }
        val count = usuarioRepository.count()

        seeder.run()
        seeder.run()

        assertEquals(count, usuarioRepository.count())
        for ((correo, usuario) in original) {
            val current = requireNotNull(usuarioRepository.findByCorreo(correo))
            assertEquals(usuario.id, current.id)
            assertEquals(usuario.passwordHash, current.passwordHash)
        }
    }

    @Test
    fun `deleted demo account is recreated without duplicating the other one`() {
        val count = usuarioRepository.count()
        val adminId = requireNotNull(usuarioRepository.findByCorreo("admin@gmail.com")).id
        usuarioRepository.delete(requireNotNull(usuarioRepository.findByCorreo("usuario@gmail.com")))
        usuarioRepository.flush()

        seeder.run()

        assertEquals(adminId, requireNotNull(usuarioRepository.findByCorreo("admin@gmail.com")).id)
        val recreated = requireNotNull(usuarioRepository.findByCorreo("usuario@gmail.com"))
        assertEquals(Roles.COMPRADOR, recreated.perfil.roleName)
        assertTrue(passwordEncoder.matches("12345678", recreated.passwordHash))
        assertEquals(count, usuarioRepository.count())
    }

    @Test
    fun `startup links demo agents to agencies and repeated startup preserves edited data`() {
        val sur = requireNotNull(agenciaRepository.findByEmail("contacto@viajesdelsur.example"))
        val andina = requireNotNull(agenciaRepository.findByEmail("contacto@rumboandino.example"))
        val agenteSur = requireNotNull(usuarioRepository.findByCorreo("agente@gmail.com"))
        val agenteAndino = requireNotNull(usuarioRepository.findByCorreo("agente.andino@gmail.com"))
        assertEquals(sur.id, (agenteSur.perfil as Agente).agencia.id)
        assertEquals(andina.id, (agenteAndino.perfil as Agente).agencia.id)
        val horizonte = requireNotNull(agenciaRepository.findByEmail("contacto@horizonte.example"))
        val agenteHorizonte = requireNotNull(usuarioRepository.findByCorreo("agente.horizonte@gmail.com"))
        assertEquals(horizonte.id, (agenteHorizonte.perfil as Agente).agencia.id)
        val agencyCount = agenciaRepository.count()
        val userCount = usuarioRepository.count()
        val passwordHash = agenteSur.passwordHash
        sur.nombre = "Nombre editado"
        agenteSur.nombre = "Agente editado"
        agenciaRepository.saveAndFlush(sur)
        usuarioRepository.saveAndFlush(agenteSur)

        seeder.run()
        seeder.run()

        assertEquals(agencyCount, agenciaRepository.count())
        assertEquals(userCount, usuarioRepository.count())
        assertEquals("Nombre editado", requireNotNull(agenciaRepository.findByEmail(sur.email)).nombre)
        val current = requireNotNull(usuarioRepository.findByCorreo(agenteSur.correo))
        assertEquals(agenteSur.id, current.id)
        assertEquals("Agente editado", current.nombre)
        assertEquals(passwordHash, current.passwordHash)
    }

    @Test
    fun `demo catalog spreads packages over every agency and destination with realistic prices per person`() {
        `when`(vueloClient.findAll()).thenReturn(vuelosDiarios())
        `when`(vueloClient.findDisponibilidad(anyLong())).thenReturn(20)

        seeder.run()

        val paquetes = paqueteRepository.findAll()
        assertEquals(8, paquetes.size)
        assertEquals(
            setOf("Bariloche", "Córdoba", "Mendoza", "Ushuaia", "Madrid", "Río de Janeiro", "Santiago"),
            paquetes.map { it.destino }.toSet(),
        )
        assertEquals(
            mapOf("Viajes del Sur" to 3, "Rumbo Andino" to 3, "Horizonte Turismo" to 2),
            paquetes.groupingBy { it.agencia.nombre }.eachCount(),
        )
        // Precios en USD por persona, vuelo y hotel incluidos.
        assertTrue(paquetes.all { it.precio in 300f..3000f }) { paquetes.map { it.destino to it.precio }.toString() }
        val precio = { destino: String -> paquetes.filter { it.destino == destino }.map { it.precio } }
        assertTrue(precio("Córdoba").max() < precio("Madrid").min())
        // Bariloche lo ofrecen dos agencias, con distinto hotel, precio y fecha de salida.
        val bariloche = paquetes.filter { it.destino == "Bariloche" }
        assertEquals(2, bariloche.map { it.agencia.id }.distinct().size)
        assertEquals(2, bariloche.map { it.hotel.id }.distinct().size)
        assertEquals(2, bariloche.map { it.precio }.distinct().size)
        assertEquals(2, bariloche.map { it.fechaInicial }.distinct().size)
        assertTrue(paquetes.all { !it.fechaFinal.isBefore(it.fechaInicial.plusDays(3)) })
        assertTrue(hotelRepository.findAll().all { it.foto.startsWith("/img/hoteles/") && it.foto.endsWith(".jpg") })
    }

    @Test
    fun `demo packages use real flight references and remain unique after restarting with newer flights`() {
        val flights = vuelosDiarios()
        `when`(vueloClient.findAll()).thenReturn(flights)
        `when`(vueloClient.findDisponibilidad(anyLong())).thenReturn(20)

        seeder.run()

        val original = paqueteRepository.findAll()
        for (paquete in original) {
            val ida = flights.single { it.id == paquete.vueloIdaId }
            val vuelta = flights.single { it.id == paquete.vueloVueltaId }
            assertEquals(paquete.destino, ida.destino)
            assertEquals(paquete.destino, vuelta.origen)
            assertEquals(ida.fecha, paquete.fechaInicial)
            assertEquals(vuelta.fecha, paquete.fechaFinal)
        }
        val hoteles = hotelRepository.count()
        `when`(vueloClient.findAll()).thenReturn(flights.map { it.copy(id = it.id + 1000, fecha = it.fecha.plusDays(10)) })
        seeder.run()
        seeder.run()
        assertEquals(original.map { it.id }.toSet(), paqueteRepository.findAll().map { it.id }.toSet())
        assertEquals(hoteles, hotelRepository.count())
        mockMvc.perform(get("/api/paquetes"))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.length()").value(8))
    }

    @Test
    fun `demo hotels get their photo and blank ones are filled without overwriting a photo loaded by hand`() {
        hotelRepository.save(Hotel(nombre = "Hotel del Lago", pais = "Argentina", foto = " "))
        hotelRepository.save(Hotel(nombre = "Hotel Madrid Centro", pais = "España", foto = "https://example.com/propia.jpg"))
        `when`(vueloClient.findAll()).thenReturn(vuelosDiarios())
        `when`(vueloClient.findDisponibilidad(anyLong())).thenReturn(20)

        seeder.run()

        val fotos = hotelRepository.findAll().associate { it.nombre to it.foto }
        assertEquals("/img/hoteles/hotel-del-lago.jpg", fotos["Hotel del Lago"])
        assertEquals("/img/hoteles/hotel-cordoba-centro.jpg", fotos["Hotel Córdoba Centro"])
        assertEquals("https://example.com/propia.jpg", fotos["Hotel Madrid Centro"])
    }

    @Test
    fun `a demo hotel without photo gets it even when flight service is unavailable`() {
        hotelRepository.save(Hotel(nombre = "Hotel Córdoba Centro", pais = "Argentina", foto = ""))
        `when`(vueloClient.findAll()).thenThrow(ResourceAccessException("offline"))

        seeder.run()

        assertEquals("/img/hoteles/hotel-cordoba-centro.jpg", requireNotNull(hotelRepository.findByNombreAndPais("Hotel Córdoba Centro", "Argentina")).foto)
        assertEquals(1L, hotelRepository.count())
    }

    @Test
    fun `unavailable flight service or incomplete routes do not prevent seeding accounts and agencies`() {
        `when`(vueloClient.findAll()).thenThrow(ResourceAccessException("offline"))
        seeder.run()
        assertEquals(0L, paqueteRepository.count())
        assertTrue(usuarioRepository.existsByCorreo("admin@gmail.com"))
        assertTrue(agenciaRepository.findByEmail("contacto@viajesdelsur.example") != null)

        doReturn(listOf(
            VueloCatalogoDTO(1, "Buenos Aires", "Bariloche", LocalDate.now().plusDays(2), 20),
            VueloCatalogoDTO(2, "Córdoba", "Buenos Aires", LocalDate.now().minusDays(1), 20),
            VueloCatalogoDTO(3, "Buenos Aires", "Madrid", LocalDate.now().plusDays(2), 0),
        )).`when`(vueloClient).findAll()
        seeder.run()
        assertEquals(0L, paqueteRepository.count())
        assertEquals(0L, hotelRepository.count())
    }

    @Test
    fun `production profile does not register the demo seeder`() {
        AnnotationConfigApplicationContext().use { context ->
            context.environment.setActiveProfiles("prod")
            context.register(DevDataSeeder::class.java)
            context.register(DevPaquetesSeeder::class.java)
            context.refresh()
            assertTrue(context.getBeansOfType(DevDataSeeder::class.java).isEmpty())
            assertTrue(context.getBeansOfType(DevPaquetesSeeder::class.java).isEmpty())
        }
    }

    // Ida y vuelta todos los días del próximo mes, para cada destino demo.
    private fun vuelosDiarios(): List<VueloCatalogoDTO> {
        val today = LocalDate.now()
        return DESTINOS.flatMapIndexed { index, destino ->
            (1..30).flatMap { dia ->
                val id = (index * 100L + dia) * 2
                listOf(
                    VueloCatalogoDTO(id, "Buenos Aires", destino, today.plusDays(dia.toLong()), 20),
                    VueloCatalogoDTO(id + 1, destino, "Buenos Aires", today.plusDays(dia.toLong()), 20),
                )
            }
        }
    }

    private companion object {
        val DESTINOS = listOf("Bariloche", "Córdoba", "Mendoza", "Salta", "Ushuaia", "Madrid", "Miami", "Río de Janeiro", "Santiago")
    }
}
