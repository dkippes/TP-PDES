package com.aterrizAR.backend.valoracion

import com.aterrizAR.backend.model.Valoracion
import com.aterrizAR.backend.reporte.DestinoValoracionesDTO
import org.springframework.data.domain.Pageable
import org.springframework.data.jpa.repository.JpaRepository
import org.springframework.data.jpa.repository.Query
import org.springframework.data.repository.query.Param

interface ValoracionRepository : JpaRepository<Valoracion, Long> {
    fun findByComprador_IdAndPaquete_Id(compradorId: Long, paqueteId: Long): Valoracion?

    fun findAllByPaquete_IdOrderByFechaDescIdDesc(paqueteId: Long): List<Valoracion>

    fun findAllByComprador_IdOrderByFechaDescIdDesc(compradorId: Long): List<Valoracion>

    @Query("""
        SELECT new com.aterrizAR.backend.reporte.DestinoValoracionesDTO(MIN(TRIM(p.destino)), AVG(v.puntaje), COUNT(v.id))
        FROM Valoracion v JOIN v.paquete p
        GROUP BY LOWER(TRIM(p.destino))
        ORDER BY AVG(v.puntaje) DESC, LOWER(TRIM(p.destino)) ASC
    """)
    fun findDestinosMejorRankeados(pageable: Pageable): List<DestinoValoracionesDTO>
}
