package com.aterrizAR.backend.model

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.JoinColumn
import jakarta.persistence.ManyToOne
import jakarta.persistence.Table
import jakarta.persistence.UniqueConstraint
import org.hibernate.annotations.ColumnDefault
import java.time.Instant

/** Valoracion de un paquete: una por comprador, sin importar cuantas veces lo haya comprado. */
@Entity
@Table(uniqueConstraints = [UniqueConstraint(name = "uk_valoracion_comprador_paquete", columnNames = ["comprador_id", "paquete_id"])])
class Valoracion(
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null,
    @Column(nullable = false)
    var puntaje: Int,
    @Column
    var comentario: String?,
    @ManyToOne(optional = false)
    @JoinColumn(name = "paquete_id", nullable = false)
    val paquete: Paquete,
    @ManyToOne(optional = false)
    @JoinColumn(name = "comprador_id", nullable = false)
    val comprador: Comprador,
    @Column(nullable = false, updatable = false)
    @ColumnDefault("CURRENT_TIMESTAMP")
    val fecha: Instant = Instant.now(),
)
