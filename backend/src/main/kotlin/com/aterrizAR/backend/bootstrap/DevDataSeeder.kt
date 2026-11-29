package com.aterrizAR.backend.bootstrap

import com.aterrizAR.backend.agencia.AgenciaRepository
import com.aterrizAR.backend.model.Administrador
import com.aterrizAR.backend.model.Agencia
import com.aterrizAR.backend.model.Agente
import com.aterrizAR.backend.model.Comprador
import com.aterrizAR.backend.model.Perfil
import com.aterrizAR.backend.model.Usuario
import com.aterrizAR.backend.usuario.UsuarioRepository
import org.springframework.boot.CommandLineRunner
import org.springframework.context.annotation.Profile
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

@Component
@Profile("dev")
class DevDataSeeder(
    private val usuarioRepository: UsuarioRepository,
    private val passwordEncoder: PasswordEncoder,
    private val agenciaRepository: AgenciaRepository,
    private val paquetesSeeder: DevPaquetesSeeder,
    private val comprasSeeder: DevComprasSeeder,
    private val valoracionesSeeder: DevValoracionesSeeder,
) : CommandLineRunner {
    @Transactional
    override fun run(vararg args: String) {
        val sur = agenciaIfMissing("Viajes del Sur", "contacto@viajesdelsur.example")
        val andina = agenciaIfMissing("Rumbo Andino", "contacto@rumboandino.example")
        val horizonte = agenciaIfMissing("Horizonte Turismo", "contacto@horizonte.example")
        createIfMissing("admin@gmail.com", "Admin", Administrador())
        createIfMissing("usuario@gmail.com", "Usuario", Comprador())
        createIfMissing("agente@gmail.com", "Agente Sur", Agente(sur))
        createIfMissing("agente.andino@gmail.com", "Agente Andino", Agente(andina))
        createIfMissing("agente.horizonte@gmail.com", "Agente Horizonte", Agente(horizonte))
        for ((correo, nombre, apellido) in COMPRADORES) createIfMissing(correo, nombre, Comprador(), apellido)
        paquetesSeeder.seed(sur, andina, horizonte)
        comprasSeeder.seed()
        valoracionesSeeder.seed()
    }

    private fun agenciaIfMissing(nombre: String, email: String): Agencia =
        agenciaRepository.findByEmail(email) ?: agenciaRepository.save(Agencia(nombre = nombre, email = email))

    private fun createIfMissing(correo: String, nombre: String, perfil: Perfil, apellido: String = "Demo") {
        if (usuarioRepository.existsByCorreo(correo)) return

        usuarioRepository.save(
            Usuario(
                nombre = nombre,
                apellido = apellido,
                correo = correo,
                direccion = "Quilmes",
                passwordHash = requireNotNull(passwordEncoder.encode("12345678")),
                perfil = perfil,
            ),
        )
    }

    private companion object {
        val COMPRADORES = listOf(
            Triple("lucia.fernandez@gmail.com", "Lucía", "Fernández"),
            Triple("martin.gomez@gmail.com", "Martín", "Gómez"),
            Triple("sofia.rodriguez@gmail.com", "Sofía", "Rodríguez"),
            Triple("joaquin.perez@gmail.com", "Joaquín", "Pérez"),
            Triple("valentina.lopez@gmail.com", "Valentina", "López"),
        )
    }
}
