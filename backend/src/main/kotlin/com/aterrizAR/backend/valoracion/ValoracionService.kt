package com.aterrizAR.backend.valoracion

import com.aterrizAR.backend.compra.CompraRepository
import com.aterrizAR.backend.model.Paquete
import com.aterrizAR.backend.model.Valoracion
import com.aterrizAR.backend.paquete.PaqueteRepository
import com.aterrizAR.backend.security.SoloComprador
import com.aterrizAR.backend.security.UsuarioAutenticado
import com.aterrizAR.backend.usuario.UsuarioRepository
import com.aterrizAR.backend.usuario.comoComprador
import org.springframework.data.repository.findByIdOrNull
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.math.BigDecimal

@Service
@Transactional(readOnly = true)
class ValoracionService(
    private val valoracionRepository: ValoracionRepository,
    private val compraRepository: CompraRepository,
    private val usuarioRepository: UsuarioRepository,
    private val paqueteRepository: PaqueteRepository,
) {
    fun listarPublicas(paqueteId: Long): ValoracionesPaqueteDTO {
        if (!paqueteRepository.existsById(paqueteId)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Paquete no encontrado")
        }
        val valoraciones = valoracionRepository.findAllByPaquete_IdOrderByFechaDescIdDesc(paqueteId).map { it.toDTO() }
        return ValoracionesPaqueteDTO(
            promedio = valoraciones.takeIf { it.isNotEmpty() }?.map { it.puntaje }?.average(),
            total = valoraciones.size,
            valoraciones = valoraciones,
        )
    }

    @SoloComprador
    fun listarPropias(autenticado: UsuarioAutenticado): List<ValoracionPropiaDTO> {
        val comprador = usuarioRepository.findByIdOrNull(autenticado.id).comoComprador("ver sus valoraciones")
        return valoracionRepository.findAllByComprador_IdOrderByFechaDescIdDesc(requireNotNull(comprador.id)).map { it.toPropiaDTO() }
    }

    @SoloComprador
    @Transactional
    fun guardar(paqueteId: Long, request: ValoracionRequestDTO, autenticado: UsuarioAutenticado): ValoracionPropiaDTO {
        val puntaje = request.puntaje
        if (puntaje == null || puntaje < BigDecimal.ZERO || puntaje > BigDecimal.TEN ||
            puntaje.stripTrailingZeros().scale() > 0 || (request.comentario?.length ?: 0) > 255) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "El puntaje debe estar entre 0 y 10 y el comentario no puede superar 255 caracteres")
        }
        // Serializa altas, ediciones y eliminaciones del comprador, incluso desde distintas pestanas.
        val comprador = usuarioRepository.findByIdForUpdate(autenticado.id).comoComprador("valorar paquetes")
        val paquete = paqueteExistente(paqueteId)
        val compradorId = requireNotNull(comprador.id)
        // Varias compras del mismo paquete son un solo viaje valorado: no suman votos al promedio.
        if (!compraRepository.existsByComprador_IdAndPaquete_Id(compradorId, paqueteId)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Solo se pueden valorar paquetes comprados")
        }
        val comentario = request.comentario?.trim()?.takeIf { it.isNotEmpty() }
        val valoracion = valoracionRepository.findByComprador_IdAndPaquete_Id(compradorId, paqueteId)?.apply {
            this.puntaje = puntaje.toInt()
            this.comentario = comentario
        } ?: Valoracion(puntaje = puntaje.toInt(), comentario = comentario, paquete = paquete, comprador = comprador)
        return valoracionRepository.saveAndFlush(valoracion).toPropiaDTO()
    }

    @SoloComprador
    @Transactional
    fun eliminar(paqueteId: Long, autenticado: UsuarioAutenticado) {
        val comprador = usuarioRepository.findByIdForUpdate(autenticado.id).comoComprador("eliminar sus valoraciones")
        paqueteExistente(paqueteId)
        valoracionRepository.findByComprador_IdAndPaquete_Id(requireNotNull(comprador.id), paqueteId)?.let { valoracionRepository.delete(it) }
    }

    private fun paqueteExistente(paqueteId: Long): Paquete =
        paqueteRepository.findByIdOrNull(paqueteId) ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Paquete no encontrado")
}
